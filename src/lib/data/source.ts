// Kontrak sumber data. Dua implementasi: Mode Demo lokal (IndexedDB) dan Server MySQL (Route Handler).

import type { PackageAction, RecipientRequest } from "../domain/actions";
import type { LocationInput } from "../domain/location";
import type { PhotoStats } from "../offline/queue";
import type {
  AccessAction, AccessLog, AnomalyRecord, AppUser, Dispute, HandoverLog, Package, PublicStatus, RecipientLocation,
} from "../domain/types";

export type DataMode = "demo" | "server";

export interface AppSettings {
  delivery_radius_m: number;
}

export interface Snapshot {
  packages: Package[];
  logs: HandoverLog[];
  anomalyRecords: AnomalyRecord[];
  disputes: Dispute[];
  accessLogs: AccessLog[];
  /** Lokasi rumah: hanya yang boleh dibaca pengguna aktif (lihat canSeeLocation) */
  locations: RecipientLocation[];
  settings?: AppSettings;
}

export const EMPTY_SNAPSHOT: Snapshot = { packages: [], logs: [], anomalyRecords: [], disputes: [], accessLogs: [], locations: [] };

export type PublicQuery = { code: string } | { last4: string; kelurahan: string };

export interface NewDisputeRequest {
  package_id: string;
  category: Dispute["category"];
  description: string;
  photo_data_url: string | null;
}

export interface FollowUpDisputeRequest {
  package_id: string;
  dispute_id: string;
  note: string;
}

export interface ImportPerlinsosResult {
  ok: true;
  period: string;
  imported: number;
  skipped: number;
  packages: Package[];
}

export type ActionResult = { ok: true; pkg: Package } | { ok: false; reason: string; retryable?: boolean };

export interface DataSource {
  readonly mode: DataMode;
  /** Mulai memuat data sesuai pengguna (null = warga/publik) */
  start(user: AppUser | null): Promise<void>;
  stop(): void;
  subscribe(fn: (s: Snapshot) => void): () => void;
  getSnapshot(): Snapshot;

  /** Serah terima, bukti terima, atau jadwal ulang. Di server, pelaku diambil dari sesi login. */
  perform(action: PackageAction, user: AppUser): Promise<ActionResult>;
  /** Pemeriksaan foto bukti (Gemini/aturan) setelah bukti terima tersimpan */
  checkPhoto(packageId: string, stats: PhotoStats): Promise<void>;
  addRecipient(req: RecipientRequest, user: AppUser): Promise<{ ok: true; pkg: Package; kode4: string; location: RecipientLocation } | { ok: false; reason: string }>;
  saveLocation(packageId: string, lokasi: LocationInput, user: AppUser): Promise<{ ok: true; location: RecipientLocation } | { ok: false; reason: string }>;
  importPerlinsos(period: string, user: AppUser): Promise<ImportPerlinsosResult | { ok: false; reason: string }>;
  saveDeliveryRadius(radiusM: number, user: AppUser): Promise<{ ok: true; delivery_radius_m: number } | { ok: false; reason: string }>;

  saveAnomalyRecord(rec: AnomalyRecord): Promise<void>;
  updateDispute(id: string, patch: Partial<Pick<Dispute, "status" | "response_note">>): Promise<void>;
  logAccess(user: AppUser, action: AccessAction, target: string): Promise<void>;
  /** Foto bukti/sanggah. Di server, pembukaan foto langsung tercatat di log akses. */
  getPhoto(kind: "proof" | "dispute", id: string, user: AppUser): Promise<string | null>;

  /** Akses publik warga */
  publicLookup(q: PublicQuery): Promise<PublicStatus[]>;
  createDispute(req: NewDisputeRequest): Promise<{ ok: true; ticket: string } | { ok: false; reason: string }>;
  followUpDispute(req: FollowUpDisputeRequest): Promise<{ ok: true } | { ok: false; reason: string }>;

  /** Khusus Mode Demo */
  reset?(): Promise<void>;
  meta?(): { generated_at: number } | null;
}
