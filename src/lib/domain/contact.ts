// Kontak penerima simulasi untuk kurir (Agen Perlinsos).
// Sesuai UU PDP, nomor HP asli tidak disimpan permanen di database SAMPAI.
// Pada produksi, kontak sementara diambil dari Perlinsos lewat SPLP hanya saat paket berstatus DALAM_PENGANTARAN.

import type { Package } from "./types";

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface RecipientContactLinks {
  /** Nomor kontak simulasi untuk tampilan, contoh: 0812-3456-7890 */
  displayPhone: string;
  /** Nomor format E.164 tanpa +, contoh: 6281234567890 */
  waPhone: string;
  /** Teks template siap kirim untuk WhatsApp dan SMS */
  message: string;
  whatsappUrl: string;
  smsUrl: string;
}

/** Menghasilkan tautan WhatsApp & SMS dengan template pesan kurir pengantar bansos. */
export function buildRecipientContact(
  pkg: Pick<Package, "id" | "item_type" | "kelurahan" | "rt_rw">,
  courierName?: string | null,
): RecipientContactLinks {
  const n = hashStr(`kontak:${pkg.id}`);
  const mid = String(1000 + (n % 9000));
  const end = String(1000 + (Math.floor(n / 9000) % 9000));
  const localPhone = `0812${mid}${end}`;
  const waPhone = `62812${mid}${end}`;
  const displayPhone = `0812-${mid}-${end}`;
  const sender = courierName?.trim() || "Petugas Agen Perlinsos";
  const message = `Halo, tabe. Saya ${sender} (SAMPAI) yang akan mengantarkan paket bantuan bansos kode ${pkg.id} (${pkg.item_type}) ke Kel. ${pkg.kelurahan}, ${pkg.rt_rw}. Apakah Anda sedang berada di rumah saat ini? Terima kasih.`;
  const encoded = encodeURIComponent(message);
  return {
    displayPhone,
    waPhone,
    message,
    whatsappUrl: `https://wa.me/${waPhone}?text=${encoded}`,
    smsUrl: `sms:${localPhone}?body=${encoded}`,
  };
}
