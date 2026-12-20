// Daftar kelurahan publik (nama dan kecamatan saja, tanpa data pribadi).
// Membaca dari MySQL (tabel `kelurahan` + kelurahan yang muncul di tabel `packages`),
// dengan cadangan daftar bawaan bila DATABASE_URL belum aktif.

import { dbConfigured } from "@/lib/server/db";
import { listKelurahan } from "@/lib/server/repo";
import { KELURAHAN } from "@/lib/seed/kelurahan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function seedList() {
  return KELURAHAN.map(({ id, name, kecamatan }) => ({ id, name, kecamatan }));
}

export async function GET() {
  if (!dbConfigured()) {
    return Response.json({ kelurahan: seedList(), source: "seed" });
  }
  try {
    const kelurahan = await listKelurahan();
    return Response.json({ kelurahan, source: "mysql" });
  } catch (e) {
    console.warn("GET /api/kelurahan fallback ke daftar bawaan:", (e as Error).message);
    return Response.json({ kelurahan: seedList(), source: "seed" });
  }
}
