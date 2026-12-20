// Cek status warga (mode MySQL). Hanya proyeksi tersamar; tidak ada hash, koordinat, atau nama petugas.

import { dbConfigured } from "@/lib/server/db";
import { isValidKelurahan, publicByCode, publicByDigits } from "@/lib/server/repo";
import { rateLimit, tooMany } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!dbConfigured()) return Response.json({ error: "Layanan cek status belum dikonfigurasi (DATABASE_URL)." }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { code?: string; last4?: string; kelurahan?: string };
  if (body.code) {
    if (!rateLimit(req, "status-kode", 30, 60_000)) return tooMany();
    return Response.json({ results: await publicByCode(body.code) });
  }
  // Kunci 4 digit dibatasi ketat agar tidak bisa ditebak beruntun.
  if (!rateLimit(req, "status-4digit", 8, 10 * 60_000)) return tooMany();
  const kelurahan = (body.kelurahan ?? "").trim();
  if (!/^\d{4}$/.test(body.last4 ?? "") || !kelurahan || !(await isValidKelurahan(kelurahan))) {
    return Response.json({ error: "Isi tepat 4 angka dan pilih kelurahan." }, { status: 400 });
  }
  return Response.json({ results: await publicByDigits(body.last4!, kelurahan) });
}
