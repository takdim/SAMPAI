// Daftar kelurahan publik (nama, kecamatan, dan titik pusat opsional; tanpa data pribadi).
// GET membaca dari MySQL (tabel `kelurahan` + kelurahan yang muncul di tabel `packages`),
// dengan cadangan daftar bawaan bila DATABASE_URL belum aktif.
// POST menambah kelurahan baru (khusus Admin Dinsos).

import { requireUser } from "@/lib/server/auth";
import { dbConfigured } from "@/lib/server/db";
import { addKelurahan, listKelurahan } from "@/lib/server/repo";
import { KELURAHAN } from "@/lib/seed/kelurahan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function seedList() {
  return KELURAHAN.map(({ id, name, kecamatan, office }) => ({
    id,
    name,
    kecamatan,
    office_lat: office.lat,
    office_lng: office.lng,
  }));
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

export async function POST(req: Request) {
  if (!dbConfigured()) {
    return Response.json({ error: "Database MySQL belum dikonfigurasi (DATABASE_URL)." }, { status: 503 });
  }
  const user = await requireUser(req, ["admin_dinsos"]);
  if (user instanceof Response) return user;

  const b = (await req.json().catch(() => null)) as {
    name?: unknown;
    kecamatan?: unknown;
    office_lat?: unknown;
    office_lng?: unknown;
  } | null;

  if (!b || typeof b.name !== "string" || typeof b.kecamatan !== "string") {
    return Response.json({ error: "Isi nama kelurahan dan kecamatan." }, { status: 400 });
  }

  const r = await addKelurahan({
    name: b.name,
    kecamatan: b.kecamatan,
    office_lat: b.office_lat === null || b.office_lat === undefined || b.office_lat === "" ? null : Number(b.office_lat),
    office_lng: b.office_lng === null || b.office_lng === undefined || b.office_lng === "" ? null : Number(b.office_lng),
  });
  return r.ok ? Response.json(r, { status: 201 }) : Response.json({ error: r.reason }, { status: r.status });
}
