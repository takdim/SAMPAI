// Tipe data klien mobile, diselaraskan dengan kontrak server SAMPAI (/api/data, /api/paket/aksi, /api/auth/*).

export type PackageStatus =
  | "TERVALIDASI"
  | "KELUAR_GUDANG"
  | "DI_KELURAHAN"
  | "DALAM_PENGANTARAN"
  | "DIJADWALKAN_ULANG"
  | "DITERIMA_WARGA";

export type Role = "petugas_gudang" | "petugas_kelurahan" | "agen_perlinsos" | "admin_dinsos";
export type Stage = "VALIDASI" | "GUDANG" | "KELURAHAN" | "AGEN" | "WARGA";
export type PriorityReason = "LANSIA" | "DISABILITAS";
export type VisitSession = "PAGI" | "SIANG" | "SORE";
export type AiCheckStatus = "MENUNGGU" | "VALID" | "MERAGUKAN" | "TIDAK_DICEK";
export type LogEvent = "DITERBITKAN" | "SERAH_TERIMA" | "DITERIMA" | "JADWAL_ULANG";
export type AnomalyType = "GPS_CLUSTER" | "PHOTO_INVALID" | "RAPID_COMPLETION" | "GPS_JAUH";
export type AnomalyStatus = "OPEN" | "INVESTIGATING" | "ESCALATED" | "RESOLVED";

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface CapturedPoint extends GeoPoint {
  accuracy_m: number | null;
}

export interface DeliveryProof {
  lat: number;
  lng: number;
  accuracy_m: number | null;
  face_verified: boolean;
  face_score: number;
  timestamp: number;
  has_photo: boolean;
  ai_check_status: AiCheckStatus;
  ai_note: string | null;
  ai_source: "gemini" | "aturan" | null;
}

export interface NextVisit {
  date: string;
  session: VisitSession;
  reason: string;
}

export interface Package {
  id: string;
  period: string;
  item_type: string;
  batch_id: string;
  kecamatan: string;
  kelurahan: string;
  rt_rw: string;
  recipient_masked_name: string;
  recipient_ref_hash: string;
  lookup_key_hash: string;
  priority_home_delivery: boolean;
  priority_reason: PriorityReason | null;
  status: PackageStatus;
  current_holder_uid: string | null;
  current_holder_name: string | null;
  current_holder_role: Role | null;
  stage_entered_at: number;
  created_at: number;
  last_updated_at: number;
  reschedule_count: number;
  next_visit: NextVisit | null;
  needs_verification: boolean;
  has_anomaly: boolean;
  sanggah_aktif: boolean;
  delivery_proof: DeliveryProof | null;
  manual_entry?: boolean;
}

export interface HandoverLog {
  id: string;
  package_id: string;
  event: LogEvent;
  from_stage: Stage;
  to_stage: Stage;
  status_after: PackageStatus;
  actor_uid: string;
  actor_name: string;
  actor_role: Role;
  lat: number | null;
  lng: number | null;
  timestamp: number;
  note: string | null;
}

export interface AnomalyAction {
  action: "VERIFIKASI_ULANG" | "ESKALASI" | "SELESAI" | "DIBUKA";
  by_uid: string;
  by_name: string;
  at: number;
  note: string | null;
}

export interface AnomalyRecord {
  id: string;
  type: AnomalyType;
  kelurahan: string;
  affected_package_ids: string[];
  severity: "HIGH" | "MEDIUM";
  status: AnomalyStatus;
  ai_summary: string | null;
  ai_source: "gemini" | "aturan" | null;
  created_at: number;
  updated_at: number;
  history: AnomalyAction[];
}

export interface RecipientLocation {
  package_id: string;
  kelurahan: string;
  lat: number;
  lng: number;
  alamat_teks: string;
  patokan: string;
  rt: string;
  rw: string;
  sumber_lokasi: "gps" | "pencarian" | "geser_peta";
  akurasi_meter: number | null;
  lokasi_diverifikasi: boolean;
  diperbarui_oleh: string;
  diperbarui_pada: number;
  simulasi: boolean;
}

export interface AppUser {
  uid: string;
  name: string;
  role: Role;
  kelurahan: string | null;
}

export interface AppSettings {
  delivery_radius_m: number;
}

export interface Snapshot {
  packages: Package[];
  logs: HandoverLog[];
  anomalyRecords: AnomalyRecord[];
  locations: RecipientLocation[];
  settings?: AppSettings;
}

export interface ServerStatus {
  mysql: boolean;
  mysql_reason?: string | null;
  gemini: boolean;
  quick_login?: boolean;
}

export type PackageAction =
  | { kind: "handover"; package_id: string; at: number; point: CapturedPoint | null }
  | {
      kind: "deliver";
      package_id: string;
      at: number;
      point: CapturedPoint;
      face_verified: boolean;
      face_score: number;
      photo_data_url: string;
    }
  | {
      kind: "reschedule";
      package_id: string;
      at: number;
      point: CapturedPoint | null;
      reason: string;
      date: string;
      session: VisitSession;
      photo_data_url: string;
    };

export interface QueuedAction {
  id: string;
  action: PackageAction;
  created_at: number;
  last_error?: string | null;
}

export type DisputeCategory = "BELUM_DITERIMA" | "TIDAK_UTUH" | "PINDAH_DOMISILI" | "LAINNYA";
export type DisputeStatus = "BARU" | "DIPROSES" | "SELESAI";

export interface DisputeMessage {
  id: string;
  sender: "WARGA" | "DINSOS";
  status_after: DisputeStatus | null;
  note: string;
  created_at: number;
}

export interface PublicDispute {
  id: string;
  category: DisputeCategory;
  status: DisputeStatus;
  response_note: string | null;
  messages: DisputeMessage[];
  created_at: number;
  updated_at: number;
}

export interface PublicStatus {
  id: string;
  kelurahan: string;
  rt: string;
  recipient_masked_name: string;
  item_type: string;
  period: string;
  status: PackageStatus;
  priority_home_delivery: boolean;
  next_visit: NextVisit | null;
  sanggah_aktif: boolean;
  disputes: PublicDispute[];
  timeline: { event: LogEvent; to_stage: Stage; status_after: PackageStatus; timestamp: number }[];
}
