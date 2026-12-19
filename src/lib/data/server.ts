// Sumber data Server MySQL: semua baca/tulis lewat Route Handler.
// Pembaruan "real-time" memakai sinkronisasi bertahap tiap 3 detik selama tab terlihat.

import type { PackageAction, RecipientRequest } from "../domain/actions";
import type { LocationInput } from "../domain/location";
import type { AccessAction, AnomalyRecord, AppUser, Dispute, Package, PublicStatus, RecipientLocation } from "../domain/types";
import type { PhotoStats } from "../offline/queue";
import { api, ApiError } from "./api-client";
import { EMPTY_SNAPSHOT, type ActionResult, type DataSource, type FollowUpDisputeRequest, type ImportPerlinsosResult, type NewDisputeRequest, type PublicQuery, type Snapshot } from "./source";

const POLL_MS = 3_000;

function upsertBy<T>(key: (x: T) => string, list: T[], items: T[]): T[] {
  if (!items.length) return list;
  const map = new Map(list.map((x) => [key(x), x]));
  for (const it of items) map.set(key(it), it);
  return [...map.values()];
}
const upsert = <T extends { id: string }>(list: T[], items: T[]) => upsertBy((x: T) => x.id, list, items);

export class ServerSource implements DataSource {
  readonly mode = "server" as const;
  private snap: Snapshot = EMPTY_SNAPSHOT;
  private version = 0;
  private listeners = new Set<(s: Snapshot) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private userKey: string | null = null;
  private syncing: Promise<void> | null = null;
  private onVisible = () => {
    // Tab kembali terlihat: ambil perubahan saat itu juga, tidak menunggu siklus berikutnya
    if (document.visibilityState === "visible") void this.sync().catch(() => undefined);
  };

  async start(user: AppUser | null) {
    const key = user ? `${user.uid}:${user.role}` : "publik";
    if (this.userKey === key) return;
    this.stop();
    this.userKey = key;
    if (!user) return; // warga memakai endpoint publik
    this.snap = EMPTY_SNAPSHOT;
    this.version = 0;
    await this.sync();
    this.timer = setInterval(() => {
      if (document.visibilityState === "visible") void this.sync().catch(() => undefined);
    }, POLL_MS);
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("focus", this.onVisible);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.onVisible);
      window.removeEventListener("focus", this.onVisible);
    }
    this.userKey = null;
  }

  /** Ambil perubahan sejak versi terakhir */
  sync(): Promise<void> {
    if (this.syncing) return this.syncing;
    this.syncing = (async () => {
      try {
        const r = await api<{ version: number; full: boolean; data: Snapshot; settings?: { delivery_radius_m: number } }>(`/api/data?since=${this.version}`);
        if (r.version === this.version && !r.full) return;
        const d = r.data;
        const s = r.full ? EMPTY_SNAPSHOT : this.snap;
        const seen = new Set(s.logs.map((l) => l.id));
        this.snap = {
          packages: upsert(s.packages, d.packages),
          logs: [...s.logs, ...d.logs.filter((l) => !seen.has(l.id))].sort((a, b) => a.timestamp - b.timestamp),
          anomalyRecords: upsert(s.anomalyRecords, d.anomalyRecords),
          disputes: upsert(s.disputes, d.disputes).sort((a, b) => b.created_at - a.created_at),
          accessLogs: upsert(s.accessLogs, d.accessLogs).sort((a, b) => b.at - a.at).slice(0, 300),
          locations: upsertBy((l) => l.package_id, s.locations, d.locations ?? []),
          settings: r.settings ?? s.settings,
        };
        this.version = r.version;
        for (const fn of this.listeners) fn(this.snap);
      } finally {
        this.syncing = null;
      }
    })();
    return this.syncing;
  }

  subscribe(fn: (s: Snapshot) => void) {
    this.listeners.add(fn);
    fn(this.snap);
    return () => void this.listeners.delete(fn);
  }

  getSnapshot() {
    return this.snap;
  }

  async perform(action: PackageAction): Promise<ActionResult> {
    try {
      const r = await api<{ ok: true; pkg: Package }>("/api/paket/aksi", { method: "POST", body: JSON.stringify(action) });
      await this.sync().catch(() => undefined);
      return r;
    } catch (e) {
      const err = e as ApiError;
      // Status 0 (jaringan) boleh dicoba ulang lewat antrean offline; penolakan aturan (409) tidak.
      return { ok: false, reason: err.message, retryable: err.status === 0 || err.status >= 500 };
    }
  }

  async checkPhoto(packageId: string, stats: PhotoStats) {
    await api("/api/paket/cek-foto", { method: "POST", body: JSON.stringify({ package_id: packageId, stats }) }).catch(() => undefined);
    await this.sync().catch(() => undefined);
  }

  async saveLocation(packageId: string, lokasi: LocationInput) {
    try {
      const r = await api<{ ok: true; location: RecipientLocation }>("/api/paket/lokasi", {
        method: "PUT",
        body: JSON.stringify({ package_id: packageId, lokasi }),
      });
      await this.sync().catch(() => undefined);
      return r;
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message };
    }
  }

  async importPerlinsos(period: string) {
    try {
      const r = await api<ImportPerlinsosResult>("/api/perlinsos-mock", { method: "POST", body: JSON.stringify({ period }) });
      await this.sync().catch(() => undefined);
      return r;
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message };
    }
  }

  async saveDeliveryRadius(radiusM: number) {
    try {
      const r = await api<{ ok: true; delivery_radius_m: number }>("/api/pengaturan", {
        method: "PUT",
        body: JSON.stringify({ delivery_radius_m: radiusM }),
      });
      await this.sync().catch(() => undefined);
      return r;
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message };
    }
  }

  async addRecipient(req: RecipientRequest) {
    try {
      const r = await api<{ ok: true; pkg: Package; kode4: string; location: RecipientLocation }>("/api/paket", { method: "POST", body: JSON.stringify(req) });
      await this.sync().catch(() => undefined);
      return r;
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message };
    }
  }

  async saveAnomalyRecord(rec: AnomalyRecord) {
    await api("/api/anomali", { method: "PUT", body: JSON.stringify(rec) });
    await this.sync().catch(() => undefined);
  }

  async updateDispute(id: string, patch: Partial<Pick<Dispute, "status" | "response_note">>) {
    await api(`/api/sanggah/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    await this.sync().catch(() => undefined);
  }

  async logAccess(_user: AppUser, action: AccessAction, target: string) {
    void _user;
    await api("/api/akses", { method: "POST", body: JSON.stringify({ action, target }) }).catch(() => undefined);
  }

  async getPhoto(kind: "proof" | "dispute", id: string) {
    const r = await api<{ data_url: string | null }>(`/api/foto?kind=${kind}&id=${encodeURIComponent(id)}`);
    void this.sync().catch(() => undefined);
    return r.data_url;
  }

  async publicLookup(q: PublicQuery): Promise<PublicStatus[]> {
    const r = await api<{ results: PublicStatus[] }>("/api/warga/status", { method: "POST", body: JSON.stringify(q) });
    return r.results ?? [];
  }

  async createDispute(req: NewDisputeRequest) {
    try {
      const r = await api<{ ticket: string }>("/api/warga/sanggah", { method: "POST", body: JSON.stringify(req) });
      return { ok: true as const, ticket: r.ticket };
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message };
    }
  }

  async followUpDispute(req: FollowUpDisputeRequest) {
    try {
      await api("/api/warga/sanggah/lanjut", { method: "POST", body: JSON.stringify(req) });
      return { ok: true as const };
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message };
    }
  }
}
