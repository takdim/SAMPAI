"use client";

// Konteks aplikasi: mode data, sesi pengguna, data, anomali turunan, dan aksi.
// Dua sumber data: Server MySQL (Route Handler) dan Mode Demo lokal (IndexedDB) sebagai cadangan.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fetchStatus, preferredMode, setMode as persistMode, type ServiceStatus } from "./mode";
import { LocalDemoSource } from "./data/local";
import { ServerSource } from "./data/server";
import { api, getToken, setToken } from "./data/api-client";
import type { DataMode, DataSource, FollowUpDisputeRequest, ImportPerlinsosResult, NewDisputeRequest, PublicQuery, Snapshot } from "./data/source";
import { EMPTY_SNAPSHOT } from "./data/source";
import { detectAnomalies } from "./domain/rules";
import { KELURAHAN, kelurahanByName } from "./seed/kelurahan";
import { demoUser } from "./seed/users";
import type { PackageAction, RecipientRequest } from "./domain/actions";
import type { CapturedPoint, RescheduleInput } from "./domain/mutations";
import { newId } from "./domain/codes";
import type { AccessAction, Anomaly, AnomalyAction, AnomalyRecord, AppUser, DetectedAnomaly, Package, RecipientLocation } from "./domain/types";
import { canSeeLocation, RADIUS_ANTAR_M, type LocationInput } from "./domain/location";
import {
  enqueue, isOnline, listQueue, markFailed, onQueueChange, removeQueued, type PhotoStats, type QueueItem,
} from "./offline/queue";

type LoadState = "idle" | "loading" | "ready" | "error";

export type ActionResult = { ok: true; queued?: boolean; pkg?: Package } | { ok: false; reason: string };
type LoginResult = { ok: true } | { ok: false; reason: string };

interface AppCtx {
  mode: DataMode | null;
  setMode(m: DataMode): void;
  status: ServiceStatus | null;
  serverAvailable: boolean;
  user: AppUser | null;
  sessionReady: boolean;
  loginPassword(email: string, password: string): Promise<LoginResult>;
  quickLogin(uid: string): Promise<LoginResult>;
  logout(): Promise<void>;

  load: LoadState;
  loadError: string | null;
  ensureData(): void;
  snapshot: Snapshot;
  pkgById: Map<string, Package>;
  /** Lokasi rumah yang boleh dibaca pengguna aktif (agen pemegang paket / Admin Dinsos) */
  locById: Map<string, RecipientLocation>;
  deliveryRadiusM: number;
  anomalies: Anomaly[];
  now: number;
  source: DataSource | null;

  handover(pkgId: string, point: CapturedPoint | null): Promise<ActionResult>;
  deliver(pkgId: string, input: { point: CapturedPoint; face_verified: boolean; face_score: number }, photo: string, stats: PhotoStats): Promise<ActionResult>;
  reschedule(pkgId: string, input: Omit<RescheduleInput, "has_photo">, photo: string): Promise<ActionResult>;
  addRecipient(req: RecipientRequest): Promise<{ ok: true; pkg: Package; kode4: string; location: RecipientLocation } | { ok: false; reason: string }>;
  saveLocation(packageId: string, lokasi: LocationInput): Promise<{ ok: true; location: RecipientLocation } | { ok: false; reason: string }>;
  importPerlinsos(period: string): Promise<ImportPerlinsosResult | { ok: false; reason: string }>;
  saveDeliveryRadius(radiusM: number): Promise<{ ok: true; delivery_radius_m: number } | { ok: false; reason: string }>;
  anomalyAction(a: Anomaly, action: AnomalyAction["action"], note: string | null): Promise<void>;
  ensureAnomalySummary(a: Anomaly, force?: boolean): Promise<void>;
  publicLookup(q: PublicQuery): ReturnType<DataSource["publicLookup"]>;
  createDispute(req: NewDisputeRequest): ReturnType<DataSource["createDispute"]>;
  followUpDispute(req: FollowUpDisputeRequest): ReturnType<DataSource["followUpDispute"]>;
  updateDispute(id: string, patch: Parameters<DataSource["updateDispute"]>[1]): Promise<void>;
  logAccess(action: AccessAction, target: string): void;
  getPhoto(kind: "proof" | "dispute", id: string): Promise<string | null>;
  resetDemo(): Promise<void>;

  queue: QueueItem[];
  online: boolean;
  syncNow(): Promise<{ sent: number; failed: number }>;
  dropQueued(id: string): Promise<void>;
}

const Ctx = createContext<AppCtx | null>(null);

const DEMO_SESSION_KEY = "sampai:sesi-demo";

function mergeAnomalies(detected: DetectedAnomaly[], records: AnomalyRecord[]): Anomaly[] {
  const byId = new Map(records.map((r) => [r.id, r]));
  return detected.map((d) => {
    const r = byId.get(d.id);
    return { ...d, status: r?.status ?? "OPEN", ai_summary: r?.ai_summary ?? null, ai_source: r?.ai_source ?? null, history: r?.history ?? [] };
  });
}

function toRecord(a: Anomaly, patch: Partial<AnomalyRecord>): AnomalyRecord {
  return {
    id: a.id, type: a.type, kelurahan: a.kelurahan, affected_package_ids: a.affected_package_ids, severity: a.severity,
    status: a.status, ai_summary: a.ai_summary, ai_source: a.ai_source, created_at: a.first_seen_at, updated_at: Date.now(), history: a.history,
    ...patch,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [mode, setModeState] = useState<DataMode | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [load, setLoad] = useState<LoadState>("idle");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY_SNAPSHOT);
  const [now, setNow] = useState(() => Date.now());
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [online, setOnline] = useState(true);
  const sourceRef = useRef<DataSource | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const wantData = useRef(false);

  // Status layanan & mode
  useEffect(() => {
    fetchStatus().then((s) => {
      setStatus(s);
      setModeState(preferredMode(s.mysql));
    });
  }, []);

  useEffect(() => {
    if (!mode) return;
    const src: DataSource = mode === "server" ? new ServerSource() : new LocalDemoSource();
    sourceRef.current?.stop();
    sourceRef.current = src;
    setSource(src);
    setSnapshot(EMPTY_SNAPSHOT);
    setLoad("idle");
    return () => src.stop();
  }, [mode]);

  // Sesi
  useEffect(() => {
    if (!mode) return;
    setSessionReady(false);
    if (mode === "demo") {
      let uid: string | null = null;
      try {
        uid = sessionStorage.getItem(DEMO_SESSION_KEY);
      } catch {
        uid = null;
      }
      setUser(uid ? demoUser(uid) ?? null : null);
      setSessionReady(true);
      return;
    }
    if (!getToken()) {
      setUser(null);
      setSessionReady(true);
      return;
    }
    api<{ user: AppUser }>("/api/auth/me")
      .then((r) => setUser(r.user))
      .catch(() => {
        setToken(null);
        setUser(null);
      })
      .finally(() => setSessionReady(true));
  }, [mode]);

  // Muat data saat diminta halaman (lazy) atau saat pengguna berganti
  const startData = useCallback(async () => {
    const src = sourceRef.current;
    if (!src) return;
    setLoad("loading");
    setLoadError(null);
    try {
      await src.start(user);
      setLoad("ready");
    } catch (e) {
      setLoad("error");
      setLoadError((e as Error).message);
    }
  }, [user]);

  useEffect(() => {
    if (!source) return;
    const unsub = source.subscribe(setSnapshot);
    if (wantData.current && sessionReady) void startData();
    return unsub;
  }, [source, sessionReady, startData]);

  const ensureData = useCallback(() => {
    wantData.current = true;
    if (load === "idle" && sessionReady && sourceRef.current) void startData();
  }, [load, sessionReady, startData]);

  // Jam berjalan untuk penanda terlambat
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Antrean offline
  const refreshQueue = useCallback(async () => {
    try {
      setQueue(await listQueue());
    } catch {
      setQueue([]);
    }
  }, []);
  useEffect(() => {
    void refreshQueue();
    const off = onQueueChange(() => void refreshQueue());
    const upd = () => setOnline(isOnline());
    upd();
    const evs = ["online", "offline", "sampai-offline", "sampai-online"];
    evs.forEach((e) => window.addEventListener(e, upd));
    return () => {
      off();
      evs.forEach((e) => window.removeEventListener(e, upd));
    };
  }, [refreshQueue]);

  const pkgById = useMemo(() => new Map(snapshot.packages.map((p) => [p.id, p])), [snapshot.packages]);
  const locById = useMemo(() => {
    // Server sudah menyaring per peran; penyaringan yang sama diterapkan untuk Mode Demo.
    const at = Date.now();
    return new Map(snapshot.locations.filter((l) => canSeeLocation(user, pkgById.get(l.package_id), at)).map((l) => [l.package_id, l]));
  }, [snapshot.locations, pkgById, user]);
  const detected = useMemo(() => detectAnomalies(snapshot.packages, KELURAHAN, locById), [snapshot.packages, locById]);
  const anomalies = useMemo(() => mergeAnomalies(detected, snapshot.anomalyRecords), [detected, snapshot.anomalyRecords]);

  // --- Aksi petugas (langsung atau lewat antrean offline) ---

  const execute = useCallback(async (item: QueueItem, actor: AppUser): Promise<{ ok: true; pkg: Package } | { ok: false; reason: string; retryable?: boolean }> => {
    const src = sourceRef.current;
    if (!src) return { ok: false, reason: "Sumber data belum siap.", retryable: true };
    const r = await src.perform(item.action, actor);
    if (r.ok && item.action.kind === "deliver" && item.photo_stats) void src.checkPhoto(item.package_id, item.photo_stats);
    return r;
  }, []);

  const submit = useCallback(
    async (action: PackageAction, stats: PhotoStats | null = null): Promise<ActionResult> => {
      if (!user || !mode) return { ok: false, reason: "Silakan masuk sebagai petugas terlebih dahulu." };
      const item: QueueItem = {
        id: newId("antre"), kind: action.kind, package_id: action.package_id, mode, actor_uid: user.uid,
        created_at: action.at, action, photo_stats: stats, state: "MENUNGGU", error: null,
      };
      if (!isOnline()) {
        await enqueue(item);
        return { ok: true, queued: true };
      }
      const r = await execute(item, user);
      // Jaringan putus di tengah jalan: simpan ke antrean, bukan dibuang
      if (!r.ok && r.retryable) {
        await enqueue(item);
        return { ok: true, queued: true };
      }
      return r.ok ? { ok: true, pkg: r.pkg } : { ok: false, reason: r.reason };
    },
    [user, mode, execute],
  );

  const syncNow = useCallback(async () => {
    let sent = 0;
    let failed = 0;
    if (!user || !isOnline()) return { sent, failed };
    for (const item of await listQueue()) {
      if (item.actor_uid !== user.uid || item.mode !== mode || item.state === "GAGAL") continue;
      const r = await execute(item, user);
      if (r.ok) {
        await removeQueued(item.id);
        sent++;
      } else if (!r.retryable) {
        await markFailed(item.id, r.reason);
        failed++;
      }
    }
    return { sent, failed };
  }, [user, mode, execute]);

  useEffect(() => {
    if (online && queue.some((q) => q.state === "MENUNGGU" && q.actor_uid === user?.uid && q.mode === mode)) void syncNow();
  }, [online, queue, user, mode, syncNow]);

  const adoptSession = (token: string, u: AppUser) => {
    setToken(token);
    setUser(u);
  };

  const value: AppCtx = {
    mode,
    setMode: (m) => {
      persistMode(m);
      setModeState(m);
    },
    status,
    serverAvailable: Boolean(status?.mysql),
    user,
    sessionReady,
    loginPassword: async (email, password) => {
      try {
        const r = await api<{ token: string; user: AppUser }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
        adoptSession(r.token, r.user);
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: (e as Error).message };
      }
    },
    quickLogin: async (uid) => {
      if (mode === "demo") {
        const u = demoUser(uid);
        if (!u) return { ok: false, reason: "Akun demo tidak dikenal." };
        try {
          sessionStorage.setItem(DEMO_SESSION_KEY, uid);
        } catch {
          /* sesi hanya di memori */
        }
        setUser(u);
        return { ok: true };
      }
      try {
        const r = await api<{ token: string; user: AppUser }>("/api/auth/demo", { method: "POST", body: JSON.stringify({ uid }) });
        adoptSession(r.token, r.user);
        return { ok: true };
      } catch (e) {
        return { ok: false, reason: (e as Error).message };
      }
    },
    logout: async () => {
      setToken(null);
      try {
        sessionStorage.removeItem(DEMO_SESSION_KEY);
      } catch {
        /* abaikan */
      }
      if (mode === "server") {
        sourceRef.current?.stop();
        setSnapshot(EMPTY_SNAPSHOT);
        setLoad("idle");
      }
      setUser(null);
    },

    load,
    loadError,
    ensureData,
    snapshot,
    pkgById,
    locById,
    deliveryRadiusM: snapshot.settings?.delivery_radius_m ?? RADIUS_ANTAR_M,
    anomalies,
    now,
    source,

    handover: (pkgId, point) => submit({ kind: "handover", package_id: pkgId, at: Date.now(), point }),
    deliver: (pkgId, input, photo, stats) =>
      submit({ kind: "deliver", package_id: pkgId, at: Date.now(), point: input.point, face_verified: input.face_verified, face_score: input.face_score, photo_data_url: photo }, stats),
    reschedule: (pkgId, input, photo) =>
      submit({ kind: "reschedule", package_id: pkgId, at: Date.now(), point: input.point, reason: input.reason, date: input.date, session: input.session, photo_data_url: photo }),
    saveLocation: async (packageId, lokasi) => {
      const src = sourceRef.current;
      if (!src || !user) return { ok: false, reason: "Silakan masuk terlebih dahulu." };
      return src.saveLocation(packageId, lokasi, user);
    },
    importPerlinsos: async (period) => {
      const src = sourceRef.current;
      if (!src || !user) return { ok: false, reason: "Silakan masuk sebagai Admin Dinsos." };
      return src.importPerlinsos(period, user);
    },
    saveDeliveryRadius: async (radiusM) => {
      const src = sourceRef.current;
      if (!src || !user) return { ok: false, reason: "Silakan masuk sebagai Admin Dinsos." };
      return src.saveDeliveryRadius(radiusM, user);
    },
    addRecipient: async (req) => {
      const src = sourceRef.current;
      if (!src || !user) return { ok: false, reason: "Silakan masuk sebagai Admin Dinsos." };
      if (!kelurahanByName(req.kelurahan)) return { ok: false, reason: "Kelurahan tidak dikenal." };
      return src.addRecipient(req, user);
    },
    anomalyAction: async (a, action, note) => {
      const src = sourceRef.current;
      if (!src || !user) return;
      const next = action === "SELESAI" ? "RESOLVED" : action === "ESKALASI" ? "ESCALATED" : action === "VERIFIKASI_ULANG" ? "INVESTIGATING" : a.status;
      const t = Date.now();
      await src.saveAnomalyRecord(toRecord(a, { status: next, updated_at: t, history: [...a.history, { action, by_uid: user.uid, by_name: user.name, at: t, note }] }));
    },
    ensureAnomalySummary: async (a, force = false) => {
      const src = sourceRef.current;
      if (!src || !user || (a.ai_summary && !force)) return;
      let summary = a.rule_summary;
      let sourceTag: "gemini" | "aturan" = "aturan";
      try {
        const res = await fetch("/api/ai/ringkas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: a.type, facts: a.facts, rule_summary: a.rule_summary }) });
        if (res.ok) {
          const body = (await res.json()) as { summary: string; source: "gemini" | "aturan" };
          summary = body.summary;
          sourceTag = body.source;
        }
      } catch {
        /* tetap pakai ringkasan aturan */
      }
      // Gemini aktif tapi sedang gagal: jangan simpan ringkasan cadangan permanen, coba lagi saat dibuka berikutnya
      if (sourceTag === "aturan" && status?.gemini) return;
      await src.saveAnomalyRecord(toRecord(a, { ai_summary: summary, ai_source: sourceTag }));
    },
    publicLookup: async (q) => {
      const src = sourceRef.current;
      if (!src) throw new Error("Sumber data belum siap. Muat ulang halaman.");
      return src.publicLookup(q);
    },
    createDispute: async (req) => {
      const src = sourceRef.current;
      if (!src) return { ok: false, reason: "Sumber data belum siap. Muat ulang halaman." };
      return src.createDispute(req);
    },
    followUpDispute: async (req) => {
      const src = sourceRef.current;
      if (!src) return { ok: false, reason: "Sumber data belum siap. Muat ulang halaman." };
      return src.followUpDispute(req);
    },
    updateDispute: async (id, patch) => {
      await sourceRef.current?.updateDispute(id, patch);
    },
    logAccess: (action, target) => {
      const src = sourceRef.current;
      if (src && user) void src.logAccess(user, action, target);
    },
    getPhoto: async (kind, id) => {
      const src = sourceRef.current;
      if (!src || !user) return null;
      return src.getPhoto(kind, id, user);
    },
    resetDemo: async () => {
      const src = sourceRef.current;
      if (src?.reset) await src.reset();
    },

    queue,
    online,
    syncNow,
    dropQueued: removeQueued,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp harus dipakai di dalam AppProvider");
  return v;
}

/** Halaman yang butuh data memanggil ini agar data dimuat (lazy) */
export function useAppData() {
  const app = useApp();
  const { ensureData, sessionReady, source } = app;
  useEffect(() => {
    if (sessionReady && source) ensureData();
  }, [ensureData, sessionReady, source]);
  return app;
}
