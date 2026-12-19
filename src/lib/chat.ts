// Kontrak percakapan asisten warga. Fungsi dijalankan di klien (sesuai mode data),
// sehingga model hanya menerima data tersamar milik paket yang ditanyakan.

import { STATUS_LABEL, STATUS_WARGA } from "./domain/status";
import { formatDateKey, formatWaktuLengkap } from "./domain/format";
import type { PublicStatus } from "./domain/types";

export type ChatTurn =
  | { role: "user"; text: string }
  | { role: "model"; text: string; raw?: unknown }
  | { role: "model_calls"; calls: ToolCall[]; raw?: unknown }
  | { role: "tool"; results: ToolResult[] };

export interface ToolCall {
  name: ToolName;
  args: Record<string, string>;
}
export interface ToolResult {
  name: ToolName;
  response: Record<string, unknown>;
}

export type ToolName = "cek_status_paket" | "cek_status_dengan_empat_digit";

export type ChatResponse =
  | { type: "calls"; calls: ToolCall[]; raw?: unknown; source: "gemini" | "aturan" }
  | { type: "text"; text: string; raw?: unknown; source: "gemini" | "aturan" };

export const TOOL_DECLARATIONS = [
  {
    name: "cek_status_paket",
    description: "Membaca status satu paket bansos berdasarkan kode paket (format PKT-XXXX-XX). Mengembalikan data tersamar saja.",
    parametersJsonSchema: {
      type: "object",
      properties: { kode_paket: { type: "string", description: "Kode paket, misalnya PKT-7F3K-21" } },
      required: ["kode_paket"],
    },
  },
  {
    name: "cek_status_dengan_empat_digit",
    description: "Mencari paket dengan kode cek 4 digit (bukan NIK) dan nama kelurahan di Kota Makassar. Dipakai bila warga tidak punya kode paket.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        empat_digit: { type: "string", description: "Tepat 4 angka" },
        kelurahan: { type: "string", description: "Nama kelurahan, misalnya Mangasa" },
      },
      required: ["empat_digit", "kelurahan"],
    },
  },
];

/** Ringkasan aman-privasi dari hasil cek status untuk dikirim ke model */
export function toolResponse(results: PublicStatus[]): Record<string, unknown> {
  if (results.length === 0) return { ditemukan: false };
  return {
    ditemukan: true,
    paket: results.map((s) => {
      const last = s.timeline[s.timeline.length - 1];
      return {
        kode: s.id,
        penerima_tersamar: s.recipient_masked_name,
        kelurahan: s.kelurahan,
        isi: s.item_type,
        status: STATUS_LABEL[s.status],
        penjelasan: STATUS_WARGA[s.status],
        diantar_ke_rumah_prioritas: s.priority_home_delivery,
        kunjungan_berikutnya: s.next_visit ? `${formatDateKey(s.next_visit.date)}, sesi ${s.next_visit.session.toLowerCase()}` : null,
        pembaruan_terakhir: last ? formatWaktuLengkap(last.timestamp) : null,
        sanggah_aktif: s.sanggah_aktif,
      };
    }),
  };
}

export const CHAT_SYSTEM = `Kamu adalah Asisten SAMPAI, pembantu warga Kota Makassar untuk mengecek status paket bansos barang (beras dan sembako) dan mengajukan sanggah.
Aturan:
- Jawab dalam bahasa Indonesia sehari-hari yang sopan dan singkat (paling banyak 4 kalimat). Pahami ungkapan lokal Makassar seperti "iye", "tabe", "ji", "mi", "di mana mi paketku".
- Untuk pertanyaan status paket, SELALU panggil fungsi. Jangan menebak status.
- Bila warga belum memberi kode paket, minta kode paket (PKT-XXXX-XX), atau kode cek 4 digit (bukan NIK) beserta kelurahan.
- Jangan pernah menyebut, menebak, atau meminta NIK lengkap, alamat lengkap, nomor HP, atau data penerima lain. Hanya bahas paket yang kodenya diberikan warga.
- Bila penerima tidak di rumah, petugas memotret depan rumah dan menjadwalkan ulang kunjungan (paling banyak 2 kali, setelah itu diverifikasi kelurahan atau Dinsos). Paket hanya diserahkan langsung kepada penerima yang lolos verifikasi wajah.
- Bila status tertulis diterima padahal warga belum menerima, atau isi paket tidak utuh, sarankan menu "Ajukan sanggah": pilih kategori, tulis uraian, lalu warga mendapat nomor tiket SGH-XXXXXX.
- Ini prototipe hackathon dengan data simulasi. Jangan mengaku sebagai layanan resmi.
- Jangan memakai tanda pisah panjang.`;
