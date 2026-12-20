// Repositori MySQL. Semua aturan akses (pengganti Security Rules) ditegakkan di sini dan di Route Handler:
// pelaku diambil dari sesi, transisi status memakai pembangun domain yang sama dengan Mode Demo.

import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db, nextSeq, tx, currentSeq } from "./db";
import { actionPhoto, buildFromAction, clampActionTime, type PackageAction, type RecipientRequest } from "../domain/actions";
import { applyPhotoCheck, buildDispute, buildRecipient, toPublicStatus } from "../domain/mutations";
import { lookupKeyHash } from "../domain/hash";
import { newId, normalizePackageCode, normalizeTicketCode } from "../domain/codes";
import { kelurahanByName, KELURAHAN, KOTA_CENTER } from "../seed/kelurahan";
import { buildPackagesFromPerlinsos, getMockPerlinsosList } from "../domain/perlinsos";
import { buildLocation, canSeeLocation, checkDeliveryDistance, RADIUS_ANTAR_M, sanitizeDeliveryRadiusM, sanitizeLocationInput, verifyByProof, type LocationInput } from "../domain/location";
import type {
  AccessAction, AccessLog, AnomalyRecord, AppUser, Dispute, DisputeMessage, HandoverLog, Kelurahan, Package, PublicStatus, RecipientLocation, Role,
} from "../domain/types";
import type { Snapshot, NewDisputeRequest, FollowUpDisputeRequest } from "../data/source";

/* ---------------- Pemetaan baris <-> objek ---------------- */

type Row = RowDataPacket & Record<string, unknown>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const bool = (v: unknown) => Boolean(Number(v));
const json = <T,>(v: unknown): T | null => (v ? (JSON.parse(String(v)) as T) : null);

export function packageToRow(p: Package, seq: number) {
  return {
    id: p.id, period: p.period, item_type: p.item_type, batch_id: p.batch_id, kecamatan: p.kecamatan, kelurahan: p.kelurahan,
    rt_rw: p.rt_rw, recipient_masked_name: p.recipient_masked_name, recipient_ref_hash: p.recipient_ref_hash, lookup_key_hash: p.lookup_key_hash,
    priority_home_delivery: p.priority_home_delivery ? 1 : 0, priority_reason: p.priority_reason,
    status: p.status, current_holder_uid: p.current_holder_uid, current_holder_name: p.current_holder_name, current_holder_role: p.current_holder_role,
    stage_entered_at: p.stage_entered_at, created_at: p.created_at, last_updated_at: p.last_updated_at, reschedule_count: p.reschedule_count,
    next_visit: p.next_visit ? JSON.stringify(p.next_visit) : null, needs_verification: p.needs_verification ? 1 : 0,
    has_anomaly: p.has_anomaly ? 1 : 0, sanggah_aktif: p.sanggah_aktif ? 1 : 0,
    delivery_proof: p.delivery_proof ? JSON.stringify(p.delivery_proof) : null, manual_entry: p.manual_entry ? 1 : 0, seq,
  };
}

function rowToPackage(r: Row): Package {
  return {
    id: String(r.id), period: String(r.period), item_type: String(r.item_type), batch_id: String(r.batch_id),
    kecamatan: String(r.kecamatan), kelurahan: String(r.kelurahan), rt_rw: String(r.rt_rw),
    recipient_masked_name: String(r.recipient_masked_name), recipient_ref_hash: String(r.recipient_ref_hash), lookup_key_hash: String(r.lookup_key_hash),
    priority_home_delivery: bool(r.priority_home_delivery), priority_reason: (r.priority_reason as Package["priority_reason"]) ?? null,
    status: r.status as Package["status"], current_holder_uid: (r.current_holder_uid as string) ?? null,
    current_holder_name: (r.current_holder_name as string) ?? null, current_holder_role: (r.current_holder_role as Role) ?? null,
    stage_entered_at: Number(r.stage_entered_at), created_at: Number(r.created_at), last_updated_at: Number(r.last_updated_at),
    reschedule_count: Number(r.reschedule_count), next_visit: json(r.next_visit), needs_verification: bool(r.needs_verification),
    has_anomaly: bool(r.has_anomaly), sanggah_aktif: bool(r.sanggah_aktif), delivery_proof: json(r.delivery_proof),
    manual_entry: bool(r.manual_entry),
  };
}

export function logToRow(l: HandoverLog, seq: number) {
  return { ...l, seq };
}

function rowToLog(r: Row): HandoverLog {
  return {
    id: String(r.id), package_id: String(r.package_id), event: r.event as HandoverLog["event"],
    from_stage: r.from_stage as HandoverLog["from_stage"], to_stage: r.to_stage as HandoverLog["to_stage"],
    status_after: r.status_after as HandoverLog["status_after"], actor_uid: String(r.actor_uid), actor_name: String(r.actor_name),
    actor_role: r.actor_role as Role, lat: num(r.lat), lng: num(r.lng), timestamp: Number(r.timestamp), note: (r.note as string) ?? null,
  };
}

function anomalyToRow(a: AnomalyRecord, seq: number) {
  return {
    id: a.id, type: a.type, kelurahan: a.kelurahan, affected_package_ids: JSON.stringify(a.affected_package_ids), severity: a.severity,
    status: a.status, ai_summary: a.ai_summary, ai_source: a.ai_source, created_at: a.created_at, updated_at: a.updated_at,
    history: JSON.stringify(a.history), seq,
  };
}

function rowToAnomaly(r: Row): AnomalyRecord {
  return {
    id: String(r.id), type: r.type as AnomalyRecord["type"], kelurahan: String(r.kelurahan),
    affected_package_ids: json<string[]>(r.affected_package_ids) ?? [], severity: r.severity as AnomalyRecord["severity"],
    status: r.status as AnomalyRecord["status"], ai_summary: (r.ai_summary as string) ?? null, ai_source: (r.ai_source as AnomalyRecord["ai_source"]) ?? null,
    created_at: Number(r.created_at), updated_at: Number(r.updated_at), history: json(r.history) ?? [],
  };
}

export function disputeToRow(d: Dispute, seq: number) {
  const { messages: _m, ...rest } = d;
  void _m;
  return { ...rest, has_photo: d.has_photo ? 1 : 0, seq };
}

function rowToDispute(r: Row): Dispute {
  return {
    id: String(r.id), package_id: String(r.package_id), kelurahan: String(r.kelurahan), category: r.category as Dispute["category"],
    description: String(r.description), has_photo: bool(r.has_photo), status: r.status as Dispute["status"],
    response_note: (r.response_note as string) ?? null, created_at: Number(r.created_at), updated_at: Number(r.updated_at),
  };
}

export function locationToRow(l: RecipientLocation, seq: number) {
  return { ...l, lokasi_diverifikasi: l.lokasi_diverifikasi ? 1 : 0, simulasi: l.simulasi ? 1 : 0, seq };
}

function rowToLocation(r: Row): RecipientLocation {
  return {
    package_id: String(r.package_id), kelurahan: String(r.kelurahan), lat: Number(r.lat), lng: Number(r.lng),
    alamat_teks: String(r.alamat_teks), patokan: String(r.patokan), rt: String(r.rt), rw: String(r.rw),
    sumber_lokasi: r.sumber_lokasi as RecipientLocation["sumber_lokasi"], akurasi_meter: num(r.akurasi_meter),
    lokasi_diverifikasi: bool(r.lokasi_diverifikasi), diperbarui_oleh: String(r.diperbarui_oleh),
    diperbarui_pada: Number(r.diperbarui_pada), simulasi: bool(r.simulasi),
  };
}

let disputeMessagesReady = false;
async function ensureDisputeMessagesTable() {
  if (disputeMessagesReady) return;
  await db().query(`
    CREATE TABLE IF NOT EXISTS dispute_messages (
      id VARCHAR(40) PRIMARY KEY,
      dispute_id VARCHAR(16) NOT NULL,
      sender VARCHAR(16) NOT NULL,
      status_after VARCHAR(12) NULL,
      note TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      INDEX idx_dmsg_disp (dispute_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  disputeMessagesReady = true;
}

function rowToDisputeMessage(r: Row): DisputeMessage {
  return {
    id: String(r.id),
    sender: r.sender === "WARGA" ? "WARGA" : "DINSOS",
    status_after: (r.status_after as Dispute["status"]) ?? null,
    note: String(r.note),
    created_at: Number(r.created_at),
  };
}

async function attachDisputeMessages(disputes: Dispute[]): Promise<Dispute[]> {
  if (!disputes.length) return disputes;
  await ensureDisputeMessagesTable();
  const ids = disputes.map((d) => d.id);
  const [rows] = await db().query<Row[]>("SELECT * FROM dispute_messages WHERE dispute_id IN (?) ORDER BY created_at ASC", [ids]);
  const byId = new Map<string, DisputeMessage[]>();
  for (const r of rows) {
    const did = String(r.dispute_id);
    const list = byId.get(did) ?? [];
    list.push(rowToDisputeMessage(r));
    byId.set(did, list);
  }
  return disputes.map((d) => ({ ...d, messages: byId.get(d.id) ?? [] }));
}

function rowToAccess(r: Row): AccessLog {
  return {
    id: String(r.id), actor_uid: String(r.actor_uid), actor_name: String(r.actor_name), actor_role: r.actor_role as Role,
    action: r.action as AccessAction, target: String(r.target), at: Number(r.at),
  };
}

/* ---------------- Pengguna ---------------- */

export async function findUserByUid(uid: string): Promise<AppUser | null> {
  const [rows] = await db().query<Row[]>("SELECT uid, name, role, kelurahan FROM users WHERE uid = ?", [uid]);
  const r = rows[0];
  return r ? { uid: String(r.uid), name: String(r.name), role: r.role as Role, kelurahan: (r.kelurahan as string) ?? null } : null;
}

export async function findUserForLogin(email: string): Promise<(AppUser & { password_hash: string }) | null> {
  const [rows] = await db().query<Row[]>("SELECT uid, name, role, kelurahan, password_hash FROM users WHERE email = ?", [email.trim().toLowerCase()]);
  const r = rows[0];
  return r ? { uid: String(r.uid), name: String(r.name), role: r.role as Role, kelurahan: (r.kelurahan as string) ?? null, password_hash: String(r.password_hash) } : null;
}

/* ---------------- Pengaturan ---------------- */

export async function getDeliveryRadiusM(conn?: PoolConnection): Promise<number> {
  const exec = conn ?? db();
  const [rows] = await exec.query<Row[]>("SELECT v FROM meta WHERE k = 'delivery_radius_m'");
  if (!rows[0]) return RADIUS_ANTAR_M;
  const checked = sanitizeDeliveryRadiusM(Number(rows[0].v));
  return checked.ok ? checked.value : RADIUS_ANTAR_M;
}

export async function setDeliveryRadiusM(user: AppUser, raw: unknown): Promise<{ ok: true; delivery_radius_m: number } | { ok: false; reason: string; status: number }> {
  const checked = sanitizeDeliveryRadiusM(raw);
  if (!checked.ok) return { ok: false, reason: checked.reason, status: 400 };
  const value = checked.value;
  await tx(async (c) => {
    await c.query("INSERT INTO meta (k, v) VALUES ('delivery_radius_m', ?) ON DUPLICATE KEY UPDATE v = VALUES(v)", [value]);
    const seq = await nextSeq(c);
    const entry: AccessLog = {
      id: newId("akses"),
      actor_uid: user.uid,
      actor_name: user.name,
      actor_role: user.role,
      action: "UBAH_PENGATURAN",
      target: `Radius antar: ${value} m`,
      at: Date.now(),
    };
    await c.query("INSERT INTO access_logs SET ?", [{ ...entry, seq }]);
  });
  return { ok: true, delivery_radius_m: value };
}

/* ---------------- Snapshot bertahap ---------------- */

export async function snapshotSince(user: AppUser, since: number): Promise<{ version: number; full: boolean; data: Snapshot; settings: { delivery_radius_m: number } }> {
  const version = await currentSeq();
  const delivery_radius_m = await getDeliveryRadiusM();
  const full = since <= 0;
  const q = async (sql: string, params: unknown[]) => (await db().query<Row[]>(sql, params))[0];
  const dinsos = user.role === "admin_dinsos";
  const packages = (await q("SELECT * FROM packages WHERE seq > ?", [since])).map(rowToPackage);
  const logs = (
    dinsos
      ? await q("SELECT * FROM handover_logs WHERE seq > ? ORDER BY `timestamp`", [since])
      : await q("SELECT * FROM handover_logs WHERE seq > ? AND actor_uid = ? ORDER BY `timestamp`", [since, user.uid])
  ).map(rowToLog);
  const anomalyRecords = dinsos
    ? (await q("SELECT * FROM anomalies WHERE seq > ?", [since])).map(rowToAnomaly)
    : user.role === "agen_perlinsos" || user.role === "petugas_kelurahan"
      ? (
          await q(
            user.kelurahan ? "SELECT * FROM anomalies WHERE seq > ? AND kelurahan = ?" : "SELECT * FROM anomalies WHERE seq > ?",
            user.kelurahan ? [since, user.kelurahan] : [since],
          )
        ).map(rowToAnomaly)
      : [];
  const rawDisputes = dinsos ? (await q("SELECT * FROM disputes WHERE seq > ? ORDER BY created_at DESC", [since])).map(rowToDispute) : [];
  const disputes = rawDisputes.length ? await attachDisputeMessages(rawDisputes) : [];
  const accessLogs = dinsos ? (await q("SELECT * FROM access_logs WHERE seq > ? ORDER BY `at` DESC LIMIT 300", [since])).map(rowToAccess) : [];
  const locations = await locationsFor(user, since);
  // Lokasi rumah adalah data pribadi: pengiriman awal ke perangkat dicatat di log akses.
  if (full && locations.length) await logAccess(user, "LIHAT_LOKASI_PENERIMA", `Sinkron perangkat · ${locations.length} titik`);
  return { version, full, data: { packages, logs, anomalyRecords, disputes, accessLogs, locations }, settings: { delivery_radius_m } };
}

/**
 * Lokasi rumah yang boleh dibaca pengguna ini (pengganti Security Rules):
 * Admin Dinsos semua; agen hanya paket yang sedang ia pegang. Petugas gudang & kelurahan tidak sama sekali.
 */
async function locationsFor(user: AppUser, since: number): Promise<RecipientLocation[]> {
  if (user.role === "admin_dinsos") {
    const [rows] = await db().query<Row[]>("SELECT * FROM recipient_locations WHERE seq > ?", [since]);
    return rows.map(rowToLocation);
  }
  if (user.role !== "agen_perlinsos") return [];
  // Ikut sertakan baris yang paketnya baru berpindah tangan (seq paket berubah) walau lokasinya tetap.
  const [rows] = await db().query<Row[]>(
    "SELECT l.*, p.status AS p_status, p.current_holder_uid AS p_holder, p.stage_entered_at AS p_stage FROM recipient_locations l JOIN packages p ON p.id = l.package_id WHERE p.current_holder_uid = ? AND (l.seq > ? OR p.seq > ?)",
    [user.uid, since, since],
  );
  const now = Date.now();
  return rows
    .filter((r) => canSeeLocation(user, { status: r.p_status, current_holder_uid: r.p_holder, stage_entered_at: Number(r.p_stage) } as Package, now))
    .map(rowToLocation);
}

/* ---------------- Aksi petugas ---------------- */

async function lockPackage(c: PoolConnection, id: string): Promise<Package | null> {
  const [rows] = await c.query<Row[]>("SELECT * FROM packages WHERE id = ? FOR UPDATE", [id]);
  return rows[0] ? rowToPackage(rows[0]) : null;
}

async function savePackage(c: PoolConnection, p: Package, seq: number) {
  const { id, ...rest } = packageToRow(p, seq);
  await c.query("UPDATE packages SET ? WHERE id = ?", [rest, id]);
}

export async function performAction(user: AppUser, a: PackageAction): Promise<{ ok: true; pkg: Package } | { ok: false; reason: string }> {
  const action = { ...a, at: clampActionTime(a.at, Date.now()) } as PackageAction;
  return tx(async (c) => {
    const current = await lockPackage(c, action.package_id);
    if (!current) return { ok: false as const, reason: `Kode paket ${action.package_id} tidak ditemukan.` };
    let home: RecipientLocation | null = null;
    if (action.kind === "deliver" || (action.kind === "handover" && user.role === "agen_perlinsos" && current.status === "DI_KELURAHAN")) {
      const [locRows] = await c.query<Row[]>("SELECT * FROM recipient_locations WHERE package_id = ? FOR UPDATE", [action.package_id]);
      home = locRows[0] ? rowToLocation(locRows[0]) : null;
    }
    const built = buildFromAction(current, user, action, { hasLocation: Boolean(home) });
    if (!built.ok) return built;
    if (action.kind === "deliver") {
      const radiusM = await getDeliveryRadiusM(c);
      const near = checkDeliveryDistance(home, action.point, radiusM);
      if (!near.ok) return { ok: false as const, reason: near.reason };
    }
    const seq = await nextSeq(c);
    await savePackage(c, built.pkg, seq);
    await c.query("INSERT INTO handover_logs SET ?", [logToRow(built.log, seq)]);
    if (action.kind === "deliver" && built.pkg.delivery_proof) {
      const verified = home ? verifyByProof(home, built.pkg.delivery_proof, action.at) : null;
      if (verified) await c.query("UPDATE recipient_locations SET lokasi_diverifikasi = 1, diperbarui_pada = ?, seq = ? WHERE package_id = ?", [verified.diperbarui_pada, seq, action.package_id]);
    }
    const photo = actionPhoto(action);
    if (photo) {
      await c.query("REPLACE INTO photos SET ?", [{ id: `proof:${action.package_id}`, data_url: photo, uploader_uid: user.uid, created_at: action.at }]);
    }
    return { ok: true as const, pkg: built.pkg };
  });
}

export async function getProofPhoto(packageId: string): Promise<string | null> {
  const [rows] = await db().query<Row[]>("SELECT data_url FROM photos WHERE id = ?", [`proof:${packageId}`]);
  return rows[0] ? String(rows[0].data_url) : null;
}

/** Simpan hasil pemeriksaan foto. Hanya agen pemegang paket, setelah paket diterima warga. */
export async function savePhotoCheck(user: AppUser, packageId: string, check: { status: "VALID" | "MERAGUKAN"; note: string | null; source: "gemini" | "aturan" }) {
  await tx(async (c) => {
    const p = await lockPackage(c, packageId);
    if (!p || p.status !== "DITERIMA_WARGA" || p.current_holder_uid !== user.uid) return;
    const seq = await nextSeq(c);
    await savePackage(c, applyPhotoCheck(p, check.status, check.note, check.source), seq);
  });
}

/* ---------------- Admin Dinsos ---------------- */

export async function importPerlinsosRecipients(user: AppUser, period: string) {
  // Versi produksi terhubung ke Perlinsos lewat SPLP (Sistem Penghubung Layanan Pemerintah).
  const recipients = getMockPerlinsosList(period);
  const [rows] = await db().query<Row[]>("SELECT id, recipient_ref_hash FROM packages");
  const existingIds = new Set(rows.map((r) => String(r.id)));
  const existingRefs = new Set(rows.map((r) => String(r.recipient_ref_hash)));
  const { created, skipped } = await buildPackagesFromPerlinsos(
    recipients,
    period,
    KELURAHAN,
    user,
    Date.now(),
    lookupSalt(),
    existingIds,
    existingRefs,
  );
  if (created.length > 0) {
    await tx(async (c) => {
      for (const item of created) {
        const seq = await nextSeq(c);
        await c.query("INSERT INTO packages SET ?", [packageToRow(item.pkg, seq)]);
        await c.query("INSERT INTO handover_logs SET ?", [logToRow(item.log, seq)]);
      }
    });
  }
  return {
    ok: true as const,
    period,
    imported: created.length,
    skipped,
    packages: created.map((c) => c.pkg),
  };
}

export async function listLocationFilledIds(user: AppUser): Promise<string[]> {
  if (user.role === "admin_dinsos") {
    const [rows] = await db().query<Row[]>("SELECT package_id FROM recipient_locations");
    return rows.map((r) => String(r.package_id));
  }
  if (user.role === "petugas_kelurahan" && user.kelurahan) {
    const [rows] = await db().query<Row[]>("SELECT package_id FROM recipient_locations WHERE kelurahan = ?", [user.kelurahan]);
    return rows.map((r) => String(r.package_id));
  }
  return [];
}

export async function saveRecipientLocation(user: AppUser, packageId: string, rawLokasi: LocationInput) {
  const pkgCode = normalizePackageCode(packageId);
  if (!pkgCode) return { ok: false as const, reason: "Kode paket tidak valid.", status: 400 };
  return tx(async (c) => {
    const pkg = await lockPackage(c, pkgCode);
    if (!pkg) return { ok: false as const, reason: "Paket tidak ditemukan.", status: 404 };
    if (user.role === "petugas_kelurahan" && user.kelurahan && user.kelurahan !== pkg.kelurahan) {
      return { ok: false as const, reason: `Paket ini untuk Kel. ${pkg.kelurahan}, bukan Kel. ${user.kelurahan}.`, status: 403 };
    }
    const kel = kelurahanByName(pkg.kelurahan);
    if (!kel) return { ok: false as const, reason: "Kelurahan tidak dikenal.", status: 400 };
    const lokasi = sanitizeLocationInput(rawLokasi, kel);
    if (!lokasi.ok) return { ok: false as const, reason: lokasi.reason, status: 400 };
    const [, rt = "01", rw = "01"] = /RT (\d+) \/ RW (\d+)/.exec(pkg.rt_rw) ?? [];
    const now = Date.now();
    const loc = buildLocation(pkg.id, kel, rt, rw, lokasi.value, user.name, now);
    const seq = await nextSeq(c);
    const row = locationToRow(loc, seq);
    await c.query("INSERT INTO recipient_locations SET ? ON DUPLICATE KEY UPDATE ?", [row, row]);
    await c.query("UPDATE packages SET last_updated_at = ?, seq = ? WHERE id = ?", [now, seq, pkg.id]);
    const entry: AccessLog = {
      id: newId("akses"),
      actor_uid: user.uid,
      actor_name: user.name,
      actor_role: user.role,
      action: "LIHAT_LOKASI_PENERIMA",
      target: `Simpan alamat ${pkg.id}`.slice(0, 64),
      at: now,
    };
    await c.query("INSERT INTO access_logs SET ?", [{ ...entry, seq }]);
    return { ok: true as const, location: loc };
  });
}

export async function createRecipient(user: AppUser, req: RecipientRequest) {
  const kel = await findKelurahanRecord(req.kelurahan);
  if (!kel) return { ok: false as const, reason: "Kelurahan tidak dikenal. Tambahkan dulu di bagian Tambah kelurahan." };
  const lokasi = sanitizeLocationInput(req.lokasi, kel);
  if (!lokasi.ok) return { ok: false as const, reason: lokasi.reason };
  const kode4 = Math.floor(Math.random() * 10_000).toString().padStart(4, "0");
  const [ids] = await db().query<Row[]>("SELECT id FROM packages");
  const built = await buildRecipient({ ...req, kelurahan: kel, kode4, lokasi: lokasi.value }, user, Date.now(), lookupSalt(), new Set(ids.map((r) => String(r.id))));
  await tx(async (c) => {
    const seq = await nextSeq(c);
    await c.query("INSERT INTO packages SET ?", [packageToRow(built.pkg, seq)]);
    await c.query("INSERT INTO handover_logs SET ?", [logToRow(built.log, seq)]);
    await c.query("INSERT INTO recipient_locations SET ?", [locationToRow(built.location, seq)]);
  });
  return { ok: true as const, pkg: built.pkg, kode4, location: built.location };
}

export async function saveAnomaly(rec: AnomalyRecord) {
  await tx(async (c) => {
    const seq = await nextSeq(c);
    const row = anomalyToRow(rec, seq);
    await c.query("INSERT INTO anomalies SET ? ON DUPLICATE KEY UPDATE ?", [row, row]);
  });
}

export async function updateDispute(id: string, patch: { status?: Dispute["status"]; response_note?: string | null }) {
  await ensureDisputeMessagesTable();
  await tx(async (c) => {
    const [rows] = await c.query<Row[]>("SELECT * FROM disputes WHERE id = ? FOR UPDATE", [id]);
    if (!rows[0]) return;
    const d = rowToDispute(rows[0]);
    const seq = await nextSeq(c);
    const now = Date.now();
    const next: Dispute = { ...d, ...(patch.status ? { status: patch.status } : {}), ...(patch.response_note !== undefined ? { response_note: patch.response_note } : {}), updated_at: now };
    await c.query("UPDATE disputes SET status = ?, response_note = ?, updated_at = ?, seq = ? WHERE id = ?", [next.status, next.response_note, next.updated_at, seq, id]);
    const trimmedNote = patch.response_note?.trim() ?? "";
    if (trimmedNote || (patch.status && patch.status !== d.status)) {
      const msgNote =
        trimmedNote ||
        (next.status === "DIPROSES"
          ? "Laporan mulai diproses Dinas Sosial."
          : next.status === "SELESAI"
            ? "Sanggah ditandai selesai."
            : "Status sanggah diperbarui.");
      await c.query("INSERT INTO dispute_messages SET ?", [{
        id: newId("dmsg"),
        dispute_id: id,
        sender: "DINSOS",
        status_after: next.status,
        note: msgNote,
        created_at: now,
      }]);
    }
    if (next.status === "SELESAI") {
      const [open] = await c.query<Row[]>("SELECT COUNT(*) AS n FROM disputes WHERE package_id = ? AND id <> ? AND status <> 'SELESAI'", [d.package_id, id]);
      if (Number(open[0].n) === 0) await c.query("UPDATE packages SET sanggah_aktif = 0, seq = ? WHERE id = ?", [seq, d.package_id]);
    } else {
      await c.query("UPDATE packages SET sanggah_aktif = 1, seq = ? WHERE id = ?", [seq, d.package_id]);
    }
  });
}

export async function logAccess(user: AppUser, action: AccessAction, target: string) {
  await tx(async (c) => {
    const seq = await nextSeq(c);
    const entry: AccessLog = { id: newId("akses"), actor_uid: user.uid, actor_name: user.name, actor_role: user.role, action, target: target.slice(0, 64), at: Date.now() };
    await c.query("INSERT INTO access_logs SET ?", [{ ...entry, seq }]);
  });
}

export async function getPhoto(kind: "proof" | "dispute", id: string): Promise<string | null> {
  const [rows] = await db().query<Row[]>("SELECT data_url FROM photos WHERE id = ?", [`${kind}:${id}`]);
  return rows[0] ? String(rows[0].data_url) : null;
}

/* ---------------- Daftar kelurahan (dinamis dari MySQL) ---------------- */

export type KelurahanItem = {
  id: string;
  name: string;
  kecamatan: string;
  office_lat?: number | null;
  office_lng?: number | null;
};

let kelurahanTableReady = false;
async function ensureKelurahanTable() {
  if (kelurahanTableReady) return;
  await db().query(`
    CREATE TABLE IF NOT EXISTS kelurahan (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(64) NOT NULL UNIQUE,
      kecamatan VARCHAR(64) NOT NULL DEFAULT '-',
      office_lat DOUBLE NULL,
      office_lng DOUBLE NULL,
      sort_order INT NOT NULL DEFAULT 100
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  const [cnt] = await db().query<Row[]>("SELECT COUNT(*) AS n FROM kelurahan");
  if (Number(cnt[0]?.n ?? 0) === 0) {
    for (let i = 0; i < KELURAHAN.length; i++) {
      const k = KELURAHAN[i];
      await db().query(
        "INSERT IGNORE INTO kelurahan (id, name, kecamatan, office_lat, office_lng, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
        [k.id, k.name, k.kecamatan, k.office.lat, k.office.lng, i + 1],
      );
    }
  }
  kelurahanTableReady = true;
}

function slugKelurahan(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "kelurahan";
}

export async function listKelurahan(): Promise<KelurahanItem[]> {
  await ensureKelurahanTable();
  const [masterRows] = await db().query<Row[]>(
    "SELECT id, name, kecamatan, office_lat, office_lng FROM kelurahan ORDER BY sort_order ASC, name ASC",
  );
  const items: KelurahanItem[] = masterRows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    kecamatan: String(r.kecamatan || "-"),
    office_lat: num(r.office_lat),
    office_lng: num(r.office_lng),
  }));
  const seen = new Set(items.map((x) => x.name.toLowerCase()));

  // Sertakan juga kelurahan yang sudah muncul di tabel paket (mis. ditambah langsung lewat SQL).
  const [pkgRows] = await db().query<Row[]>(
    "SELECT kelurahan AS name, MAX(kecamatan) AS kecamatan FROM packages WHERE kelurahan IS NOT NULL AND TRIM(kelurahan) <> '' GROUP BY kelurahan ORDER BY kelurahan ASC",
  );
  for (const r of pkgRows) {
    const name = String(r.name).trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    items.push({
      id: slugKelurahan(name),
      name,
      kecamatan: String(r.kecamatan || "-"),
      office_lat: null,
      office_lng: null,
    });
  }
  return items;
}

export async function findKelurahanRecord(name: string): Promise<Kelurahan | null> {
  const target = name.trim().toLowerCase();
  if (!target) return null;
  const list = await listKelurahan();
  const found = list.find((k) => k.name.trim().toLowerCase() === target);
  if (!found) {
    const seed = kelurahanByName(name.trim());
    return seed ?? null;
  }
  const seed = kelurahanByName(found.name);
  const office =
    typeof found.office_lat === "number" && Number.isFinite(found.office_lat) &&
    typeof found.office_lng === "number" && Number.isFinite(found.office_lng)
      ? { lat: found.office_lat, lng: found.office_lng }
      : seed?.office ?? KOTA_CENTER;
  return {
    id: found.id,
    name: found.name,
    kecamatan: found.kecamatan,
    office,
    posko: seed?.posko ?? [office],
  };
}

export async function addKelurahan(input: {
  name: string;
  kecamatan: string;
  office_lat?: number | null;
  office_lng?: number | null;
}): Promise<{ ok: true; kelurahan: KelurahanItem } | { ok: false; reason: string; status: number }> {
  const name = input.name.replace(/\s+/g, " ").trim().slice(0, 64);
  const kecamatan = input.kecamatan.replace(/\s+/g, " ").trim().slice(0, 64);
  if (name.length < 2) return { ok: false, reason: "Nama kelurahan minimal 2 karakter.", status: 400 };
  if (kecamatan.length < 2) return { ok: false, reason: "Nama kecamatan minimal 2 karakter.", status: 400 };

  const hasLat = input.office_lat !== null && input.office_lat !== undefined && String(input.office_lat).trim() !== "";
  const hasLng = input.office_lng !== null && input.office_lng !== undefined && String(input.office_lng).trim() !== "";
  if (hasLat !== hasLng) {
    return { ok: false, reason: "Isi kedua koordinat (lintang dan bujur) atau kosongkan keduanya.", status: 400 };
  }
  const lat = hasLat ? Number(input.office_lat) : null;
  const lng = hasLng ? Number(input.office_lng) : null;
  if (hasLat && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat!) > 90 || Math.abs(lng!) > 180)) {
    return { ok: false, reason: "Koordinat tidak valid (lintang -90..90, bujur -180..180).", status: 400 };
  }

  await ensureKelurahanTable();
  const [dup] = await db().query<Row[]>("SELECT name FROM kelurahan WHERE LOWER(name) = LOWER(?) LIMIT 1", [name]);
  if (dup[0]) {
    return { ok: false, reason: `Kelurahan "${String(dup[0].name)}" sudah terdaftar.`, status: 409 };
  }

  const baseId = slugKelurahan(name);
  let id = baseId;
  const [idRows] = await db().query<Row[]>("SELECT id FROM kelurahan WHERE id = ? LIMIT 1", [id]);
  if (idRows[0]) id = `${baseId}-${Date.now().toString(36).slice(-4)}`;

  const [maxRow] = await db().query<Row[]>("SELECT COALESCE(MAX(sort_order), 10) AS m FROM kelurahan");
  const sortOrder = Number(maxRow[0]?.m ?? 10) + 1;

  await db().query(
    "INSERT INTO kelurahan (id, name, kecamatan, office_lat, office_lng, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
    [id, name, kecamatan, lat, lng, sortOrder],
  );
  return {
    ok: true,
    kelurahan: { id, name, kecamatan, office_lat: lat, office_lng: lng },
  };
}

export async function isValidKelurahan(name: string): Promise<boolean> {
  const target = name.trim().toLowerCase();
  if (!target) return false;
  const list = await listKelurahan();
  return list.some((k) => k.name.trim().toLowerCase() === target);
}

/* ---------------- Publik (warga) ---------------- */

export function lookupSalt(): string {
  const s = process.env.LOOKUP_SALT ?? "";
  if (s.length < 16) throw new Error("LOOKUP_SALT minimal 16 karakter.");
  return s;
}

async function project(pkgs: Package[]): Promise<PublicStatus[]> {
  if (!pkgs.length) return [];
  const ids = pkgs.map((p) => p.id);
  const [[logRows], [disputeRows]] = await Promise.all([
    db().query<Row[]>("SELECT * FROM handover_logs WHERE package_id IN (?) ORDER BY `timestamp`", [ids]),
    db().query<Row[]>("SELECT * FROM disputes WHERE package_id IN (?) ORDER BY created_at DESC", [ids]),
  ]);
  const logs = logRows.map(rowToLog);
  const disputes = await attachDisputeMessages(disputeRows.map(rowToDispute));
  return pkgs.map((p) => toPublicStatus(p, logs, disputes));
}

export async function publicByCode(code: string): Promise<PublicStatus[]> {
  const pkgCode = normalizePackageCode(code);
  if (pkgCode) {
    const [rows] = await db().query<Row[]>("SELECT * FROM packages WHERE id = ?", [pkgCode]);
    return project(rows.map(rowToPackage));
  }
  const ticketCode = normalizeTicketCode(code);
  if (!ticketCode) return [];
  const [dRows] = await db().query<Row[]>("SELECT package_id FROM disputes WHERE id = ?", [ticketCode]);
  if (!dRows[0]) return [];
  const [rows] = await db().query<Row[]>("SELECT * FROM packages WHERE id = ?", [String(dRows[0].package_id)]);
  return project(rows.map(rowToPackage));
}

export async function publicByDigits(last4: string, kelurahan: string): Promise<PublicStatus[]> {
  const hash = await lookupKeyHash(last4, kelurahan, lookupSalt());
  const [rows] = await db().query<Row[]>("SELECT * FROM packages WHERE lookup_key_hash = ? LIMIT 3", [hash]);
  return project(rows.map(rowToPackage));
}

export async function createDisputePublic(req: NewDisputeRequest): Promise<{ ok: true; ticket: string } | { ok: false; reason: string; status: number }> {
  const code = normalizePackageCode(req.package_id);
  if (!code) return { ok: false, reason: "Kode paket tidak valid.", status: 400 };
  return tx(async (c) => {
    const p = await lockPackage(c, code);
    if (!p) return { ok: false as const, reason: "Kode paket tidak ditemukan. Periksa kembali kode pada stiker atau kartu paket.", status: 404 };
    const [ids] = await c.query<Row[]>("SELECT id FROM disputes");
    const d = buildDispute({ package_id: code, category: req.category, description: req.description, has_photo: Boolean(req.photo_data_url) }, p, Date.now(), new Set(ids.map((r) => String(r.id))));
    const seq = await nextSeq(c);
    await c.query("INSERT INTO disputes SET ?", [disputeToRow(d, seq)]);
    await c.query("UPDATE packages SET sanggah_aktif = 1, seq = ? WHERE id = ?", [seq, code]);
    if (req.photo_data_url) await c.query("INSERT INTO photos SET ?", [{ id: `dispute:${d.id}`, data_url: req.photo_data_url, uploader_uid: null, created_at: d.created_at }]);
    return { ok: true as const, ticket: d.id };
  });
}

export async function followUpDisputePublic(req: FollowUpDisputeRequest): Promise<{ ok: true } | { ok: false; reason: string; status: number }> {
  const pkgCode = normalizePackageCode(req.package_id);
  const ticketCode = normalizeTicketCode(req.dispute_id);
  const note = req.note.trim().slice(0, 400);
  if (!pkgCode || !ticketCode) return { ok: false, reason: "Kode paket atau nomor tiket tidak valid.", status: 400 };
  if (note.length < 5) return { ok: false, reason: "Tulis keterangan minimal 5 karakter.", status: 400 };
  await ensureDisputeMessagesTable();
  return tx(async (c) => {
    const [rows] = await c.query<Row[]>("SELECT * FROM disputes WHERE id = ? FOR UPDATE", [ticketCode]);
    if (!rows[0]) return { ok: false as const, reason: "Tiket sanggah tidak ditemukan.", status: 404 };
    const d = rowToDispute(rows[0]);
    if (d.package_id !== pkgCode) return { ok: false as const, reason: "Tiket tidak cocok dengan kode paket.", status: 400 };
    const now = Date.now();
    const seq = await nextSeq(c);
    const nextStatus: Dispute["status"] = d.status === "SELESAI" ? "DIPROSES" : d.status;
    await c.query("INSERT INTO dispute_messages SET ?", [{
      id: newId("dmsg"),
      dispute_id: ticketCode,
      sender: "WARGA",
      status_after: nextStatus !== d.status ? nextStatus : null,
      note,
      created_at: now,
    }]);
    await c.query("UPDATE disputes SET status = ?, updated_at = ?, seq = ? WHERE id = ?", [nextStatus, now, seq, ticketCode]);
    await c.query("UPDATE packages SET sanggah_aktif = 1, seq = ? WHERE id = ?", [seq, pkgCode]);
    return { ok: true as const };
  });
}

export type { ResultSetHeader };
