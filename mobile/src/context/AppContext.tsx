import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type {
  AiCheckStatus,
  AnomalyRecord,
  AppUser,
  CapturedPoint,
  HandoverLog,
  Package,
  PackageAction,
  QueuedAction,
  RecipientLocation,
  Snapshot,
  VisitSession,
} from "../types";
import {
  ApiError,
  fetchMe,
  fetchSnapshotSince,
  loginRequest,
  sendPackageAction,
  triggerPhotoCheck,
} from "../lib/api";
import {
  clearCachedSnapshot,
  DEFAULT_SERVER_URL,
  getCachedSnapshot,
  getOfflineQueue,
  getServerUrl,
  getStoredUser,
  getToken,
  saveCachedSnapshot,
  saveOfflineQueue,
  setServerUrl as persistServerUrl,
  setStoredUser,
  setToken as persistToken,
} from "../lib/storage";
import { RADIUS_ANTAR_M } from "../lib/domain";

const EMPTY_SNAPSHOT: Snapshot = {
  packages: [],
  logs: [],
  anomalyRecords: [],
  locations: [],
};

function mergeById<T>(prev: T[], next: T[], keyOf: (item: T) => string): T[] {
  if (!next.length) return prev;
  const map = new Map<string, T>();
  for (const item of prev) map.set(keyOf(item), item);
  for (const item of next) map.set(keyOf(item), item);
  return Array.from(map.values());
}

function mergeSnapshot(
  prev: Snapshot,
  delta: Snapshot,
  full: boolean,
  settings?: { delivery_radius_m: number },
): Snapshot {
  const nextSettings = settings ?? prev.settings;
  if (full) {
    return {
      packages: delta.packages ?? [],
      logs: delta.logs ?? [],
      anomalyRecords: delta.anomalyRecords ?? [],
      locations: delta.locations ?? [],
      settings: nextSettings,
    };
  }
  return {
    packages: mergeById(prev.packages, delta.packages ?? [], (p) => p.id),
    logs: mergeById(prev.logs, delta.logs ?? [], (l) => l.id).sort((a, b) => a.timestamp - b.timestamp),
    anomalyRecords: mergeById(prev.anomalyRecords, delta.anomalyRecords ?? [], (a) => a.id),
    locations: mergeById(prev.locations, delta.locations ?? [], (l) => l.package_id),
    settings: nextSettings,
  };
}

export type ActionResult =
  | { ok: true; queued: boolean; photoCheck?: { status: AiCheckStatus; note: string | null; source: "gemini" | "aturan" } | null }
  | { ok: false; reason: string };

interface AppContextValue {
  booting: boolean;
  serverUrl: string;
  updateServerUrl: (url: string) => Promise<string>;
  user: AppUser | null;
  token: string | null;
  snapshot: Snapshot;
  pkgById: Map<string, Package>;
  locById: Map<string, RecipientLocation>;
  deliveryRadiusM: number;
  syncing: boolean;
  syncError: string | null;
  lastSyncedAt: number | null;
  queue: QueuedAction[];
  now: number;
  login: (email: string, password: string, customUrl?: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  logout: () => Promise<void>;
  syncNow: (full?: boolean) => Promise<void>;
  flushQueue: () => Promise<{ sent: number; failed: number }>;
  handover: (packageId: string, point: CapturedPoint | null) => Promise<ActionResult>;
  deliver: (
    packageId: string,
    payload: { point: CapturedPoint; face_verified: boolean; face_score: number; photo_data_url: string },
  ) => Promise<ActionResult>;
  reschedule: (
    packageId: string,
    payload: { reason: string; date: string; session: VisitSession; point: CapturedPoint | null; photo_data_url: string },
  ) => Promise<ActionResult>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [serverUrl, setServerUrlState] = useState(DEFAULT_SERVER_URL);
  const [token, setTokenState] = useState<string | null>(null);
  const [user, setUserState] = useState<AppUser | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY_SNAPSHOT);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [queue, setQueue] = useState<QueuedAction[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const versionRef = useRef(0);
  const snapshotRef = useRef<Snapshot>(EMPTY_SNAPSHOT);
  const syncingRef = useRef(false);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const logout = useCallback(async () => {
    await Promise.all([persistToken(null), setStoredUser(null), clearCachedSnapshot()]);
    versionRef.current = 0;
    setTokenState(null);
    setUserState(null);
    setSnapshot(EMPTY_SNAPSHOT);
    setSyncError(null);
    setLastSyncedAt(null);
  }, []);

  const syncWith = useCallback(
    async (baseUrl: string, activeToken: string, forceFull = false) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      setSyncing(true);
      try {
        const since = forceFull ? 0 : versionRef.current;
        const res = await fetchSnapshotSince(baseUrl, activeToken, since);
        const merged = mergeSnapshot(snapshotRef.current, res.data, res.full, res.settings);
        versionRef.current = res.version;
        snapshotRef.current = merged;
        setSnapshot(merged);
        setLastSyncedAt(Date.now());
        setSyncError(null);
        await saveCachedSnapshot(res.version, merged);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          await logout();
          setSyncError("Sesi berakhir. Silakan masuk kembali.");
        } else {
          setSyncError(err instanceof Error ? err.message : "Gagal menyinkronkan data.");
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
      }
    },
    [logout],
  );

  // Restore sesi tersimpan saat aplikasi dibuka
  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        const [savedUrl, savedToken, savedUser, cached, savedQueue] = await Promise.all([
          getServerUrl(),
          getToken(),
          getStoredUser(),
          getCachedSnapshot(),
          getOfflineQueue(),
        ]);
        if (!mounted) return;
        setServerUrlState(savedUrl);
        setQueue(savedQueue);

        if (cached) {
          versionRef.current = cached.version;
          snapshotRef.current = cached.snapshot;
          setSnapshot(cached.snapshot);
        }

        if (savedToken && savedUser) {
          setTokenState(savedToken);
          setUserState(savedUser);
          // Verifikasi sesi & sinkron diam-diam di latar
          try {
            const me = await fetchMe(savedUrl, savedToken);
            if (!mounted) return;
            setUserState(me.user);
            await setStoredUser(me.user);
            await syncWith(savedUrl, savedToken, !cached);
          } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
              await logout();
            } else {
              // Tetap izinkan mode offline memakai cache terakhir
              setSyncError("Mode offline: menampilkan data terakhir di perangkat.");
            }
          }
        }
      } finally {
        if (mounted) setBooting(false);
      }
    };
    void boot();
    return () => {
      mounted = false;
    };
  }, [logout, syncWith]);

  const flushQueue = useCallback(async (): Promise<{ sent: number; failed: number }> => {
    if (!token) return { sent: 0, failed: 0 };
    const current = await getOfflineQueue();
    if (!current.length) return { sent: 0, failed: 0 };

    const remaining: QueuedAction[] = [];
    let sent = 0;
    let failed = 0;

    for (const item of current) {
      try {
        await sendPackageAction(serverUrl, token, item.action);
        sent++;
        if (item.action.kind === "deliver") {
          void triggerPhotoCheck(serverUrl, token, item.action.package_id).catch(() => {});
        }
      } catch (err) {
        if (err instanceof ApiError && !err.isNetwork && err.status >= 400 && err.status < 500 && err.status !== 401) {
          // Ditolak permanen oleh aturan server (mis. duplikat)
          failed++;
        } else {
          remaining.push({
            ...item,
            last_error: err instanceof Error ? err.message : "Gagal kirim",
          });
          failed++;
        }
      }
    }

    setQueue(remaining);
    await saveOfflineQueue(remaining);
    if (sent > 0) {
      await syncWith(serverUrl, token, false);
    }
    return { sent, failed };
  }, [serverUrl, syncWith, token]);

  // Sinkron berkala setiap 20 detik selama petugas login
  useEffect(() => {
    if (!token || !user) return;
    const timer = setInterval(() => {
      void (async () => {
        if (queue.length > 0) await flushQueue();
        await syncWith(serverUrl, token, false);
      })();
    }, 20_000);
    return () => clearInterval(timer);
  }, [flushQueue, queue.length, serverUrl, syncWith, token, user]);

  const updateServerUrl = useCallback(async (url: string) => {
    const clean = await persistServerUrl(url);
    setServerUrlState(clean);
    return clean;
  }, []);

  const login = useCallback(
    async (email: string, password: string, customUrl?: string) => {
      const targetUrl = customUrl ? await persistServerUrl(customUrl) : serverUrl;
      if (customUrl) setServerUrlState(targetUrl);
      try {
        const res = await loginRequest(targetUrl, email, password);
        if (res.user.role === "admin_dinsos") {
          return {
            ok: false as const,
            error: "Akun Admin Dinsos memakai dashboard web di komputer. Aplikasi mobile khusus petugas lapangan.",
          };
        }
        await clearCachedSnapshot();
        versionRef.current = 0;
        snapshotRef.current = EMPTY_SNAPSHOT;
        setSnapshot(EMPTY_SNAPSHOT);

        await Promise.all([persistToken(res.token), setStoredUser(res.user)]);
        setTokenState(res.token);
        setUserState(res.user);
        await syncWith(targetUrl, res.token, true);
        return { ok: true as const };
      } catch (err) {
        return {
          ok: false as const,
          error: err instanceof Error ? err.message : "Gagal masuk ke server SAMPAI.",
        };
      }
    },
    [serverUrl, syncWith],
  );

  const syncNow = useCallback(
    async (full = false) => {
      if (!token) return;
      if (queue.length > 0) await flushQueue();
      await syncWith(serverUrl, token, full);
    },
    [flushQueue, queue.length, serverUrl, syncWith, token],
  );

  const runAction = useCallback(
    async (action: PackageAction): Promise<ActionResult> => {
      if (!token) return { ok: false, reason: "Belum masuk." };
      try {
        await sendPackageAction(serverUrl, token, action);
        let photoCheck: { status: AiCheckStatus; note: string | null; source: "gemini" | "aturan" } | null = null;
        if (action.kind === "deliver") {
          try {
            photoCheck = await triggerPhotoCheck(serverUrl, token, action.package_id);
          } catch {
            photoCheck = null;
          }
        }
        await syncWith(serverUrl, token, false);
        return { ok: true, queued: false, photoCheck };
      } catch (err) {
        if (err instanceof ApiError && err.isNetwork) {
          const entry: QueuedAction = {
            id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            action,
            created_at: Date.now(),
            last_error: err.message,
          };
          const nextQueue = [...queue, entry];
          setQueue(nextQueue);
          await saveOfflineQueue(nextQueue);
          return { ok: true, queued: true, photoCheck: null };
        }
        if (err instanceof ApiError && err.status === 401) {
          await logout();
        }
        return {
          ok: false,
          reason: err instanceof Error ? err.message : "Gagal mengirim data ke server.",
        };
      }
    },
    [logout, queue, serverUrl, syncWith, token],
  );

  const handover = useCallback(
    (packageId: string, point: CapturedPoint | null) =>
      runAction({ kind: "handover", package_id: packageId, at: Date.now(), point }),
    [runAction],
  );

  const deliver = useCallback(
    (
      packageId: string,
      payload: { point: CapturedPoint; face_verified: boolean; face_score: number; photo_data_url: string },
    ) =>
      runAction({
        kind: "deliver",
        package_id: packageId,
        at: Date.now(),
        point: payload.point,
        face_verified: payload.face_verified,
        face_score: payload.face_score,
        photo_data_url: payload.photo_data_url,
      }),
    [runAction],
  );

  const reschedule = useCallback(
    (
      packageId: string,
      payload: { reason: string; date: string; session: VisitSession; point: CapturedPoint | null; photo_data_url: string },
    ) =>
      runAction({
        kind: "reschedule",
        package_id: packageId,
        at: Date.now(),
        point: payload.point,
        reason: payload.reason,
        date: payload.date,
        session: payload.session,
        photo_data_url: payload.photo_data_url,
      }),
    [runAction],
  );

  const pkgById = useMemo(() => new Map<string, Package>(snapshot.packages.map((p) => [p.id, p])), [snapshot.packages]);
  const locById = useMemo(
    () => new Map<string, RecipientLocation>(snapshot.locations.map((l) => [l.package_id, l])),
    [snapshot.locations],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      booting,
      serverUrl,
      updateServerUrl,
      user,
      token,
      snapshot,
      pkgById,
      locById,
      deliveryRadiusM: snapshot.settings?.delivery_radius_m ?? RADIUS_ANTAR_M,
      syncing,
      syncError,
      lastSyncedAt,
      queue,
      now,
      login,
      logout,
      syncNow,
      flushQueue,
      handover,
      deliver,
      reschedule,
    }),
    [
      booting,
      deliver,
      flushQueue,
      handover,
      lastSyncedAt,
      locById,
      login,
      logout,
      now,
      pkgById,
      queue,
      reschedule,
      serverUrl,
      snapshot,
      syncError,
      syncNow,
      syncing,
      token,
      updateServerUrl,
      user,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp harus dipakai di dalam AppProvider.");
  return ctx;
}
