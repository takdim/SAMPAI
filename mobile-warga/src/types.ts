export type PackageStatus =
  | "TERVALIDASI"
  | "KELUAR_GUDANG"
  | "DI_KELURAHAN"
  | "DALAM_PENGANTARAN"
  | "DIJADWALKAN_ULANG"
  | "DITERIMA_WARGA";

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
  next_visit: { date: string; session: string; reason: string } | null;
  sanggah_aktif: boolean;
  disputes: PublicDispute[];
  timeline: { event: string; to_stage: string; status_after: PackageStatus; timestamp: number }[];
}

export const STATUS_LABEL: Record<PackageStatus, string> = {
  TERVALIDASI: "Daftar penerima dari Perlinsos (data simulasi)",
  KELUAR_GUDANG: "Keluar gudang",
  DI_KELURAHAN: "Di kantor kelurahan",
  DALAM_PENGANTARAN: "Dalam pengantaran",
  DIJADWALKAN_ULANG: "Dijadwalkan ulang",
  DITERIMA_WARGA: "Diterima warga",
};

export function normalizePackageCode(raw: string): string | null {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = clean.match(/^PKT([A-Z0-9]{4})([A-Z0-9]{2})$/);
  return m ? `PKT-${m[1]}-${m[2]}` : null;
}

export function formatWita(epochMs: number): string {
  const d = new Date(epochMs + 8 * 3_600_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}.${mm} WITA`;
}
