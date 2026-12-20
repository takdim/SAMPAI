// Mode Demo lokal: seluruh data simulasi (2.000 paket) tersimpan di IndexedDB peramban.
// Perubahan disiarkan lewat BroadcastChannel sehingga dashboard di tab lain ikut berubah langsung.

import { openDB, type IDBPDatabase } from "idb";
import { generateSeed, SEED_VERSION } from "../seed/generate";
import { DEMO_SALT, lookupKeyHash } from "../domain/hash";
import { normalizePackageCode, normalizeTicketCode } from "../domain/codes";
import { applyPhotoCheck, buildDispute, buildRecipient, toPublicStatus } from "../domain/mutations";
import { actionPhoto, buildFromAction, type PackageAction, type RecipientRequest } from "../domain/actions";
import type { AccessAction, AccessLog, AnomalyRecord, AppUser, Dispute, DisputeMessage, HandoverLog, Package, RecipientLocation } from "../domain/types";
import { buildLocation, checkDeliveryDistance, RADIUS_ANTAR_M, sanitizeDeliveryRadiusM, sanitizeLocationInput, verifyByProof, type LocationInput } from "../domain/location";
import { newId } from "../domain/codes";
import { kelurahanByName, KELURAHAN } from "../seed/kelurahan";
import { findDemoOrSeedKelurahan } from "../use-kelurahan";
import { buildPackagesFromPerlinsos, getMockPerlinsosList } from "../domain/perlinsos";
import type { PhotoStats } from "../offline/queue";
import { checkPhotoRemote, photoCheckByRules } from "./photo-check-client";
import type { ActionResult, DataSource, FollowUpDisputeRequest, NewDisputeRequest, PublicQuery, Snapshot } from "./source";

const DB_NAME = "sampai-demo";
const STORES = ["packages", "logs", "anomalies", "disputes", "access_logs", "locations", "photos", "meta"] as const;
const KEY_PATH: Partial<Record<(typeof STORES)[number], string>> = { meta: "key", locations: "package_id" };
type StoreName = (typeof STORES)[number];

type Msg =
  | { type: "put"; store: Exclude<StoreName, "photos" | "meta">; records: unknown[] }
  | { type: "settings"; delivery_radius_m: number }
  | { type: "reset" };

export const DEMO_TOTAL = 2000;

export class LocalDemoSource implements DataSource {
  readonly mode = "demo" as const;
  private db: IDBPDatabase | null = null;
  private snap: Snapshot = { packages: [], logs: [], anomalyRecords: [], disputes: [], accessLogs: [], locations: [] };
  private listeners = new Set<(s: Snapshot) => void>();
  private channel: BroadcastChannel | null = null;
  private started: Promise<void> | null = null;
  private generatedAt: number | null = null;

  start(_user?: AppUser | null): Promise<void> {
    void _user;
    if (!this.started) this.started = this.load();
    return this.started;
  }

  stop() {
    /* data lokal tetap di memori; tidak ada langganan jaringan */
  }

  private async open() {
    if (this.db) return this.db;
    this.db = await openDB(DB_NAME, 2, {
      upgrade(db) {
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: KEY_PATH[s] ?? "id" });
        }
      },
    });
    return this.db;
  }

  private async load() {
    const db = await this.open();
    const meta = (await db.get("meta", "seed")) as { key: string; version: number; generated_at: number } | undefined;
    if (!meta || meta.version !== SEED_VERSION) await this.seed();
    else this.generatedAt = meta.generated_at;
    await this.readAll();
    if (typeof BroadcastChannel !== "undefined" && !this.channel) {
      this.channel = new BroadcastChannel(DB_NAME);
      this.channel.onmessage = (e: MessageEvent<Msg>) => this.onRemote(e.data);
    }
  }

  private async seed() {
    const db = await this.open();
    const now = Date.now();
    const data = await generateSeed({ total: DEMO_TOTAL, now, salt: DEMO_SALT });
    const tx = db.transaction([...STORES], "readwrite");
    await Promise.all(STORES.map((s) => tx.objectStore(s).clear()));
    for (const p of data.packages) tx.objectStore("packages").put(p);
    for (const l of data.logs) tx.objectStore("logs").put(l);
    for (const d of data.disputes) tx.objectStore("disputes").put(d);
    for (const l of data.locations) tx.objectStore("locations").put(l);
    tx.objectStore("meta").put({ key: "seed", version: SEED_VERSION, generated_at: now });
    await tx.done;
    this.generatedAt = now;
  }

  private async readAll() {
    const db = await this.open();
    const [packages, logs, anomalyRecords, disputes, accessLogs, locations, radiusMeta] = await Promise.all([
      db.getAll("packages"), db.getAll("logs"), db.getAll("anomalies"), db.getAll("disputes"), db.getAll("access_logs"), db.getAll("locations"),
      db.get("meta", "delivery_radius_m"),
    ]);
    const checkedRadius = sanitizeDeliveryRadiusM((radiusMeta as { value?: unknown } | undefined)?.value);
    this.snap = {
      packages: packages as Package[],
      logs: (logs as HandoverLog[]).sort((a, b) => a.timestamp - b.timestamp),
      anomalyRecords: anomalyRecords as AnomalyRecord[],
      disputes: (disputes as Dispute[]).sort((a, b) => b.created_at - a.created_at),
      accessLogs: (accessLogs as AccessLog[]).sort((a, b) => b.at - a.at),
      locations: locations as RecipientLocation[],
      settings: { delivery_radius_m: checkedRadius.ok ? checkedRadius.value : RADIUS_ANTAR_M },
    };
    this.emit();
  }

  private emit() {
    for (const fn of this.listeners) fn(this.snap);
  }

  subscribe(fn: (s: Snapshot) => void) {
    this.listeners.add(fn);
    fn(this.snap);
    return () => void this.listeners.delete(fn);
  }

  getSnapshot() {
    return this.snap;
  }

  meta() {
    return this.generatedAt ? { generated_at: this.generatedAt } : null;
  }

  /** Terapkan rekaman ke memori (lokal maupun dari tab lain) */
  private apply(store: Exclude<StoreName, "photos" | "meta">, records: unknown[]) {
    const upsert = <T extends { id: string }>(list: T[], items: T[]) => {
      const map = new Map(list.map((x) => [x.id, x]));
      for (const it of items) map.set(it.id, it);
      return [...map.values()];
    };
    const s = this.snap;
    switch (store) {
      case "packages":
        this.snap = { ...s, packages: upsert(s.packages, records as Package[]) };
        break;
      case "logs":
        this.snap = { ...s, logs: [...s.logs, ...(records as HandoverLog[])].sort((a, b) => a.timestamp - b.timestamp) };
        break;
      case "anomalies":
        this.snap = { ...s, anomalyRecords: upsert(s.anomalyRecords, records as AnomalyRecord[]) };
        break;
      case "disputes":
        this.snap = { ...s, disputes: upsert(s.disputes, records as Dispute[]).sort((a, b) => b.created_at - a.created_at) };
        break;
      case "access_logs":
        this.snap = { ...s, accessLogs: [...(records as AccessLog[]), ...s.accessLogs] };
        break;
      case "locations": {
        const map = new Map(s.locations.map((l) => [l.package_id, l]));
        for (const l of records as RecipientLocation[]) map.set(l.package_id, l);
        this.snap = { ...s, locations: [...map.values()] };
        break;
      }
    }
  }

  private onRemote(msg: Msg) {
    if (msg.type === "reset") {
      void this.readAll();
      return;
    }
    if (msg.type === "settings") {
      this.snap = { ...this.snap, settings: { delivery_radius_m: msg.delivery_radius_m } };
      this.emit();
      return;
    }
    this.apply(msg.store, msg.records);
    this.emit();
  }

  private async put(store: Exclude<StoreName, "photos" | "meta">, records: unknown[]) {
    const db = await this.open();
    const tx = db.transaction(store, "readwrite");
    for (const r of records) tx.store.put(r);
    await tx.done;
    this.apply(store, records);
    this.channel?.postMessage({ type: "put", store, records } satisfies Msg);
  }

  async perform(action: PackageAction, user: AppUser): Promise<ActionResult> {
    await this.start();
    const db = await this.open();
    const current = (await db.get("packages", action.package_id)) as Package | undefined;
    if (!current) return { ok: false, reason: `Kode paket ${action.package_id} tidak ditemukan.` };
    const home =
      action.kind === "deliver" || (action.kind === "handover" && user.role === "agen_perlinsos" && current.status === "DI_KELURAHAN")
        ? ((await db.get("locations", action.package_id)) as RecipientLocation | undefined)
        : undefined;
    const built = buildFromAction(current, user, action, { hasLocation: Boolean(home) });
    if (!built.ok) return built;
    if (action.kind === "deliver") {
      const radiusM = this.snap.settings?.delivery_radius_m ?? RADIUS_ANTAR_M;
      const near = checkDeliveryDistance(home, action.point, radiusM);
      if (!near.ok) return { ok: false as const, reason: near.reason };
    }
    const photo = action.kind === "reschedule" ? null : actionPhoto(action);
    if (photo) await db.put("photos", { id: `proof:${action.package_id}`, data_url: photo, created_at: Date.now() });
    await this.put("packages", [built.pkg]);
    await this.put("logs", [built.log]);
    if (action.kind === "deliver" && built.pkg.delivery_proof) {
      const verified = home ? verifyByProof(home, built.pkg.delivery_proof, action.at) : null;
      if (verified) await this.put("locations", [verified]);
    }
    this.emit();
    return { ok: true, pkg: built.pkg };
  }

  async checkPhoto(packageId: string, stats: PhotoStats) {
    const db = await this.open();
    const photo = (await db.get("photos", `proof:${packageId}`)) as { data_url: string } | undefined;
    const r = photo ? await checkPhotoRemote(photo.data_url, stats) : photoCheckByRules(stats);
    const current = (await db.get("packages", packageId)) as Package | undefined;
    if (!current) return;
    await this.put("packages", [applyPhotoCheck(current, r.status, r.note, r.source)]);
    this.emit();
  }

  async saveLocation(packageId: string, rawLokasi: LocationInput, user: AppUser) {
    await this.start();
    const db = await this.open();
    const pkg = (await db.get("packages", packageId)) as Package | undefined;
    if (!pkg) return { ok: false as const, reason: "Paket tidak ditemukan." };
    if (user.role === "petugas_kelurahan" && user.kelurahan && user.kelurahan !== pkg.kelurahan) {
      return { ok: false as const, reason: `Paket ini untuk Kel. ${pkg.kelurahan}, bukan Kel. ${user.kelurahan}.` };
    }
    const kel = kelurahanByName(pkg.kelurahan);
    if (!kel) return { ok: false as const, reason: "Kelurahan tidak dikenal." };
    const lokasi = sanitizeLocationInput(rawLokasi, kel);
    if (!lokasi.ok) return { ok: false as const, reason: lokasi.reason };
    const [, rt = "01", rw = "01"] = /RT (\d+) \/ RW (\d+)/.exec(pkg.rt_rw) ?? [];
    const now = Date.now();
    const loc = buildLocation(pkg.id, kel, rt, rw, lokasi.value, user.name, now);
    await this.put("locations", [loc]);
    await this.put("packages", [{ ...pkg, last_updated_at: now }]);
    await this.logAccess(user, "LIHAT_LOKASI_PENERIMA", `Simpan alamat ${pkg.id}`);
    this.emit();
    return { ok: true as const, location: loc };
  }

  async importPerlinsos(period: string, user: AppUser) {
    await this.start();
    // Versi produksi terhubung ke Perlinsos lewat SPLP (Sistem Penghubung Layanan Pemerintah).
    const recipients = getMockPerlinsosList(period);
    const existingIds = new Set(this.snap.packages.map((p) => p.id));
    const existingRefs = new Set(this.snap.packages.map((p) => p.recipient_ref_hash));
    const { created, skipped } = await buildPackagesFromPerlinsos(
      recipients,
      period,
      KELURAHAN,
      user,
      Date.now(),
      DEMO_SALT,
      existingIds,
      existingRefs,
    );
    if (created.length > 0) {
      await this.put("packages", created.map((c) => c.pkg));
      await this.put("logs", created.map((c) => c.log));
      this.emit();
    }
    return {
      ok: true as const,
      period,
      imported: created.length,
      skipped,
      packages: created.map((c) => c.pkg),
    };
  }

  async saveDeliveryRadius(radiusM: number, user: AppUser) {
    await this.start();
    const checked = sanitizeDeliveryRadiusM(radiusM);
    if (!checked.ok) return checked;
    const db = await this.open();
    await db.put("meta", { key: "delivery_radius_m", value: checked.value });
    this.snap = { ...this.snap, settings: { delivery_radius_m: checked.value } };
    this.channel?.postMessage({ type: "settings", delivery_radius_m: checked.value } satisfies Msg);
    await this.logAccess(user, "UBAH_PENGATURAN", `Radius antar: ${checked.value} m`);
    this.emit();
    return { ok: true as const, delivery_radius_m: checked.value };
  }

  async addRecipient(req: RecipientRequest, user: AppUser) {
    const kel = kelurahanByName(req.kelurahan) ?? findDemoOrSeedKelurahan(req.kelurahan);
    if (!kel) return { ok: false as const, reason: "Kelurahan tidak dikenal. Tambahkan dulu di bagian Tambah kelurahan." };
    const lokasi = sanitizeLocationInput(req.lokasi, kel);
    if (!lokasi.ok) return { ok: false as const, reason: lokasi.reason };
    const kode4 = Math.floor(Math.random() * 10_000).toString().padStart(4, "0");
    const built = await buildRecipient({ ...req, kelurahan: kel, kode4, lokasi: lokasi.value }, user, Date.now(), DEMO_SALT, new Set(this.snap.packages.map((p) => p.id)));
    await this.put("packages", [built.pkg]);
    await this.put("logs", [built.log]);
    await this.put("locations", [built.location]);
    this.emit();
    return { ok: true as const, pkg: built.pkg, kode4, location: built.location };
  }

  async saveAnomalyRecord(rec: AnomalyRecord) {
    await this.put("anomalies", [rec]);
    this.emit();
  }

  async updateDispute(id: string, patch: Partial<Pick<Dispute, "status" | "response_note">>) {
    const db = await this.open();
    const d = (await db.get("disputes", id)) as Dispute | undefined;
    if (!d) return;
    const now = Date.now();
    const nextStatus = patch.status ?? d.status;
    const trimmedNote = patch.response_note?.trim() ?? "";
    const messages: DisputeMessage[] = [...(d.messages ?? [])];
    if (trimmedNote || (patch.status && patch.status !== d.status)) {
      messages.push({
        id: newId("dmsg"),
        sender: "DINSOS",
        status_after: nextStatus,
        note:
          trimmedNote ||
          (nextStatus === "DIPROSES"
            ? "Laporan mulai diproses Dinas Sosial."
            : nextStatus === "SELESAI"
              ? "Sanggah ditandai selesai."
              : "Status sanggah diperbarui."),
        created_at: now,
      });
    }
    const next: Dispute = { ...d, ...patch, messages, updated_at: now };
    await this.put("disputes", [next]);
    if (patch.status === "SELESAI") {
      const stillOpen = this.snap.disputes.some((x) => x.package_id === d.package_id && x.id !== id && x.status !== "SELESAI");
      if (!stillOpen) {
        const p = (await db.get("packages", d.package_id)) as Package | undefined;
        if (p) await this.put("packages", [{ ...p, sanggah_aktif: false }]);
      }
    } else if (patch.status) {
      const p = (await db.get("packages", d.package_id)) as Package | undefined;
      if (p && !p.sanggah_aktif) await this.put("packages", [{ ...p, sanggah_aktif: true }]);
    }
    this.emit();
  }

  async logAccess(user: AppUser, action: AccessAction, target: string) {
    const entry: AccessLog = { id: newId("akses"), actor_uid: user.uid, actor_name: user.name, actor_role: user.role, action, target, at: Date.now() };
    await this.put("access_logs", [entry]);
    this.emit();
  }

  async getPhoto(kind: "proof" | "dispute", id: string, user: AppUser) {
    await this.logAccess(user, kind === "proof" ? "LIHAT_FOTO_BUKTI" : "LIHAT_FOTO_SANGGAH", id);
    const db = await this.open();
    const rec = (await db.get("photos", `${kind}:${id}`)) as { data_url: string } | undefined;
    return rec?.data_url ?? null;
  }

  async publicLookup(q: PublicQuery) {
    await this.start();
    if ("code" in q) {
      const pkgCode = normalizePackageCode(q.code);
      if (pkgCode) {
        const p = this.snap.packages.find((x) => x.id === pkgCode);
        return p ? [toPublicStatus(p, this.snap.logs, this.snap.disputes)] : [];
      }
      const ticketCode = normalizeTicketCode(q.code);
      const disp = ticketCode ? this.snap.disputes.find((d) => d.id === ticketCode) : undefined;
      const p = disp ? this.snap.packages.find((x) => x.id === disp.package_id) : undefined;
      return p ? [toPublicStatus(p, this.snap.logs, this.snap.disputes)] : [];
    }
    const hash = await lookupKeyHash(q.last4, q.kelurahan, DEMO_SALT);
    return this.snap.packages
      .filter((p) => p.lookup_key_hash === hash)
      .slice(0, 3)
      .map((p) => toPublicStatus(p, this.snap.logs, this.snap.disputes));
  }

  async createDispute(req: NewDisputeRequest) {
    await this.start();
    const code = normalizePackageCode(req.package_id);
    const pkg = code ? this.snap.packages.find((p) => p.id === code) : undefined;
    if (!pkg) return { ok: false as const, reason: "Kode paket tidak ditemukan. Periksa kembali kode pada kartu atau stiker paket." };
    if (req.description.trim().length < 10) return { ok: false as const, reason: "Uraian minimal 10 karakter." };
    const d = buildDispute({ ...req, package_id: pkg.id, has_photo: Boolean(req.photo_data_url) }, pkg, Date.now(), new Set(this.snap.disputes.map((x) => x.id)));
    const db = await this.open();
    if (req.photo_data_url) await db.put("photos", { id: `dispute:${d.id}`, data_url: req.photo_data_url, created_at: Date.now() });
    await this.put("disputes", [d]);
    await this.put("packages", [{ ...pkg, sanggah_aktif: true }]);
    this.emit();
    return { ok: true as const, ticket: d.id };
  }

  async followUpDispute(req: FollowUpDisputeRequest) {
    await this.start();
    const pkgCode = normalizePackageCode(req.package_id);
    const ticketCode = normalizeTicketCode(req.dispute_id);
    const note = req.note.trim().slice(0, 400);
    if (!pkgCode || !ticketCode) return { ok: false as const, reason: "Kode paket atau nomor tiket tidak valid." };
    if (note.length < 5) return { ok: false as const, reason: "Tulis keterangan minimal 5 karakter." };
    const db = await this.open();
    const d = (await db.get("disputes", ticketCode)) as Dispute | undefined;
    if (!d || d.package_id !== pkgCode) return { ok: false as const, reason: "Tiket sanggah tidak ditemukan." };
    const now = Date.now();
    const nextStatus: Dispute["status"] = d.status === "SELESAI" ? "DIPROSES" : d.status;
    const messages: DisputeMessage[] = [
      ...(d.messages ?? []),
      { id: newId("dmsg"), sender: "WARGA", status_after: nextStatus !== d.status ? nextStatus : null, note, created_at: now },
    ];
    await this.put("disputes", [{ ...d, status: nextStatus, messages, updated_at: now }]);
    const pkg = (await db.get("packages", pkgCode)) as Package | undefined;
    if (pkg && !pkg.sanggah_aktif) await this.put("packages", [{ ...pkg, sanggah_aktif: true }]);
    this.emit();
    return { ok: true as const };
  }

  async reset() {
    await this.seed();
    await this.readAll();
    this.channel?.postMessage({ type: "reset" } satisfies Msg);
  }
}
