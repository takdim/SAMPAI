// Model data SAMPAI. Bentuk yang sama dipakai Mode Demo lokal dan server MySQL.
// Semua waktu disimpan sebagai epoch milidetik (UTC) dan ditampilkan dalam WITA.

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

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface Kelurahan {
  id: string;
  name: string;
  kecamatan: string;
  /** Titik kantor kelurahan (simulasi) */
  office: GeoPoint;
  /** Posko resmi penyaluran: titik yang dikecualikan dari aturan klaster GPS */
  posko: GeoPoint[];
}

export type AiCheckStatus = "MENUNGGU" | "VALID" | "MERAGUKAN" | "TIDAK_DICEK";

export interface DeliveryProof {
  lat: number;
  lng: number;
  accuracy_m: number | null;
  /** Hasil simulasi verifikasi wajah. Gambar wajah tidak pernah disimpan. */
  face_verified: boolean;
  face_score: number;
  timestamp: number;
  has_photo: boolean;
  /** Data simulasi: jalur foto contoh lokal (mis. /sim/foto-gelap.jpg) */
  photo_sample?: string | null;
  ai_check_status: AiCheckStatus;
  ai_note: string | null;
  ai_source: "gemini" | "aturan" | null;
}

export interface NextVisit {
  date: string; // YYYY-MM-DD (WITA)
  session: VisitSession;
  reason: string;
}

export interface Package {
  id: string; // PKT-XXXX-XX, kode acak tanpa NIK
  period: string;
  item_type: string;
  batch_id: string;
  kecamatan: string;
  kelurahan: string;
  rt_rw: string;
  recipient_masked_name: string;
  /** Rujukan acak ke daftar penerima dari Perlinsos (data simulasi), bukan NIK */
  recipient_ref_hash: string;
  /** Hash dari 4 digit + kelurahan + salt; dipakai untuk cek status warga */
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
  /** true bila dibuat dari formulir data simulasi (layar input penerima) */
  manual_entry?: boolean;
}

export type LogEvent = "DITERBITKAN" | "SERAH_TERIMA" | "DITERIMA" | "JADWAL_ULANG";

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

export type AnomalyType = "GPS_CLUSTER" | "PHOTO_INVALID" | "RAPID_COMPLETION" | "GPS_JAUH";
export type AnomalyStatus = "OPEN" | "INVESTIGATING" | "ESCALATED" | "RESOLVED";
export type Severity = "HIGH" | "MEDIUM";

export interface AnomalyAction {
  action: "VERIFIKASI_ULANG" | "ESKALASI" | "SELESAI" | "DIBUKA";
  by_uid: string;
  by_name: string;
  at: number;
  note: string | null;
}

/** Anomali hasil aturan deterministik (dihitung ulang dari data setiap saat) */
export interface DetectedAnomaly {
  id: string;
  type: AnomalyType;
  kelurahan: string;
  affected_package_ids: string[];
  severity: Severity;
  rule_summary: string;
  center: GeoPoint | null;
  first_seen_at: number;
  facts: Record<string, string | number>;
}

/** Catatan tindak lanjut yang disimpan (status + ringkasan AI) */
export interface AnomalyRecord {
  id: string;
  type: AnomalyType;
  kelurahan: string;
  affected_package_ids: string[];
  severity: Severity;
  status: AnomalyStatus;
  ai_summary: string | null;
  ai_source: "gemini" | "aturan" | null;
  created_at: number;
  updated_at: number;
  history: AnomalyAction[];
}

export type Anomaly = DetectedAnomaly & {
  status: AnomalyStatus;
  ai_summary: string | null;
  ai_source: "gemini" | "aturan" | null;
  history: AnomalyAction[];
};

export type DisputeCategory = "BELUM_DITERIMA" | "TIDAK_UTUH" | "PINDAH_DOMISILI" | "LAINNYA";
export type DisputeStatus = "BARU" | "DIPROSES" | "SELESAI";

export interface DisputeMessage {
  id: string;
  sender: "WARGA" | "DINSOS";
  status_after: DisputeStatus | null;
  note: string;
  created_at: number;
}

export interface Dispute {
  id: string; // SGH-XXXXXX
  package_id: string;
  kelurahan: string;
  category: DisputeCategory;
  description: string;
  has_photo: boolean;
  status: DisputeStatus;
  response_note: string | null;
  messages?: DisputeMessage[];
  created_at: number;
  updated_at: number;
}

export type AccessAction =
  | "LIHAT_FOTO_BUKTI"
  | "LIHAT_JEJAK_PAKET"
  | "LIHAT_SANGGAH"
  | "LIHAT_FOTO_SANGGAH"
  | "UNDUH_LAPORAN_CSV"
  | "CETAK_LAPORAN"
  | "LIHAT_LOKASI_PENERIMA"
  | "UBAH_PENGATURAN";

export interface AccessLog {
  id: string;
  actor_uid: string;
  actor_name: string;
  actor_role: Role;
  action: AccessAction;
  target: string;
  at: number;
}

export type SumberLokasi = "gps" | "pencarian" | "geser_peta";

/**
 * Lokasi rumah penerima. Termasuk data pribadi: hanya dikirim ke agen yang sedang memegang paketnya
 * dan Admin Dinsos, dan setiap pembukaannya dicatat di log akses. Tidak pernah tampil di halaman warga.
 */
export interface RecipientLocation {
  package_id: string;
  kelurahan: string;
  /** Presisi 6 desimal (±0,1 m) */
  lat: number;
  lng: number;
  /** Hasil reverse geocoding atau ketikan petugas; bisa diedit */
  alamat_teks: string;
  /** Patokan untuk petugas antar, mis. "Lorong 3, rumah pagar hijau sebelah masjid" */
  patokan: string;
  rt: string;
  rw: string;
  sumber_lokasi: SumberLokasi;
  akurasi_meter: number | null;
  /** true setelah bukti terima dicatat dalam radius 50 m dari titik ini */
  lokasi_diverifikasi: boolean;
  diperbarui_oleh: string;
  diperbarui_pada: number;
  /** Data simulasi (seed), bukan alamat sungguhan */
  simulasi: boolean;
}

export interface AppUser {
  uid: string;
  name: string;
  role: Role;
  kelurahan: string | null;
}

/** Proyeksi sanggah yang aman ditampilkan ke warga (tanpa isi uraian mentah) */
export interface PublicDispute {
  id: string;
  category: DisputeCategory;
  status: DisputeStatus;
  response_note: string | null;
  messages: DisputeMessage[];
  created_at: number;
  updated_at: number;
}

/** Proyeksi publik untuk warga: tanpa hash, tanpa koordinat, tanpa pemegang personal */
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
