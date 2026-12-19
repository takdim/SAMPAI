// F-WRG-03 / F-AI-03: asisten warga dengan function calling terbatas.
// Fungsi dieksekusi di klien sesuai mode data; server hanya meneruskan ke Gemini.

import type { Content, Part } from "@google/genai";
import { generate, hasGemini, tidy } from "@/lib/server/gemini";
import { rateLimit, tooMany } from "@/lib/server/rate-limit";
import { CHAT_SYSTEM, TOOL_DECLARATIONS, type ChatResponse, type ChatTurn, type ToolCall } from "@/lib/chat";
import { normalizePackageCode, PACKAGE_CODE_RE } from "@/lib/domain/codes";
import { KELURAHAN } from "@/lib/seed/kelurahan";

export const runtime = "nodejs";

function toContents(history: ChatTurn[]): Content[] {
  return history.slice(-16).map((t): Content => {
    if (t.role === "user") return { role: "user", parts: [{ text: t.text.slice(0, 800) }] };
    if (t.role === "model") return (t.raw as Content) ?? { role: "model", parts: [{ text: t.text }] };
    if (t.role === "model_calls") return (t.raw as Content) ?? { role: "model", parts: t.calls.map((c) => ({ functionCall: { name: c.name, args: c.args } })) };
    return { role: "user", parts: t.results.map((r): Part => ({ functionResponse: { name: r.name, response: r.response } })) };
  });
}

/** Jawaban berbasis aturan bila Gemini tidak dikonfigurasi */
function byRules(history: ChatTurn[]): ChatResponse {
  const last = history[history.length - 1];
  if (last?.role === "tool") {
    const r = last.results[0]?.response as { ditemukan?: boolean; paket?: Record<string, unknown>[] } | undefined;
    if (!r?.ditemukan || !r.paket?.length) {
      return { type: "text", source: "aturan", text: "Paket dengan data itu tidak ditemukan. Periksa lagi kode paket pada stiker atau kartu (PKT-XXXX-XX), atau coba kode cek 4 digit bersama nama kelurahan." };
    }
    const p = r.paket[0];
    const parts = [`Paket ${p.kode} untuk ${p.penerima_tersamar}, Kel. ${p.kelurahan}: ${String(p.status).toLowerCase()}.`, String(p.penjelasan)];
    if (p.kunjungan_berikutnya) parts.push(`Kunjungan berikutnya ${p.kunjungan_berikutnya}.`);
    if (p.status === "Diterima warga") parts.push("Bila Anda belum menerimanya, pilih Ajukan sanggah.");
    return { type: "text", source: "aturan", text: parts.join(" ") };
  }
  const text = last?.role === "user" ? last.text : "";
  const lower = text.toLowerCase();
  const code = text.match(PACKAGE_CODE_RE)?.[0];
  if (code) {
    const kode = normalizePackageCode(code);
    if (kode) return { type: "calls", source: "aturan", calls: [{ name: "cek_status_paket", args: { kode_paket: kode } }] };
  }
  const digits = text.match(/\b\d{4}\b/)?.[0];
  const kel = KELURAHAN.find((k) => lower.includes(k.name.toLowerCase()));
  if (digits && kel) return { type: "calls", source: "aturan", calls: [{ name: "cek_status_dengan_empat_digit", args: { empat_digit: digits, kelurahan: kel.name } }] };
  if (/sanggah|lapor|belum (sampai|terima|diterima)|tidak utuh|kurang/.test(lower)) {
    return { type: "text", source: "aturan", text: "Untuk melapor, buka menu Ajukan sanggah, masukkan kode paket, pilih kendalanya, lalu tulis uraian singkat. Anda akan mendapat nomor tiket SGH untuk memantau tindak lanjut Dinsos." };
  }
  if (/jadwal|tidak (di|ada di) rumah|ulang|kapan/.test(lower)) {
    return { type: "text", source: "aturan", text: "Bila Anda tidak di rumah saat petugas datang, petugas memotret depan rumah dan menjadwalkan kunjungan berikutnya, paling banyak 2 kali. Kirim kode paket Anda untuk melihat jadwal kunjungan berikutnya." };
  }
  if (digits && !kel) return { type: "text", source: "aturan", text: "Sebutkan juga nama kelurahan Anda, misalnya: 4821 Mangasa." };
  return { type: "text", source: "aturan", text: "Tabe, saya bisa membantu cek posisi paket bansos. Kirim kode paket (contoh PKT-7F3K-21), atau kode cek 4 digit beserta nama kelurahan." };
}

export async function POST(req: Request) {
  if (!rateLimit(req, "chat", 40, 60_000)) return tooMany();
  const body = (await req.json().catch(() => ({}))) as { history?: ChatTurn[] };
  const history = Array.isArray(body.history) ? body.history : [];
  if (!history.length) return Response.json({ error: "Pesan kosong." }, { status: 400 });
  if (!hasGemini()) return Response.json(byRules(history));

  try {
    const res = await generate({
      contents: toContents(history),
      config: { systemInstruction: CHAT_SYSTEM, tools: [{ functionDeclarations: TOOL_DECLARATIONS }], temperature: 0.3, maxOutputTokens: 400 },
    });
    const raw = res.candidates?.[0]?.content;
    const calls = (res.functionCalls ?? [])
      .filter((c) => c.name === "cek_status_paket" || c.name === "cek_status_dengan_empat_digit")
      .map((c) => ({ name: c.name, args: Object.fromEntries(Object.entries(c.args ?? {}).map(([k, v]) => [k, String(v)])) }) as ToolCall);
    if (calls.length) return Response.json({ type: "calls", calls, raw, source: "gemini" } satisfies ChatResponse);
    const text = res.text ? tidy(res.text) : "";
    if (!text) return Response.json(byRules(history));
    return Response.json({ type: "text", text, raw, source: "gemini" } satisfies ChatResponse);
  } catch {
    return Response.json(byRules(history));
  }
}
