// Pengaturan operasional SAMPAI (radius jarak maksimal bukti terima).
// Semua pengguna masuk dapat membaca; hanya Admin Dinsos yang dapat mengubah.

import { requireUser } from "@/lib/server/auth";
import { getDeliveryRadiusM, setDeliveryRadiusM } from "@/lib/server/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const delivery_radius_m = await getDeliveryRadiusM();
  return Response.json({ delivery_radius_m });
}

export async function PUT(req: Request) {
  const user = await requireUser(req, ["admin_dinsos"]);
  if (user instanceof Response) return user;
  const body = (await req.json().catch(() => null)) as { delivery_radius_m?: unknown } | null;
  if (!body || body.delivery_radius_m === undefined) {
    return Response.json({ error: "Nilai jarak antar wajib diisi." }, { status: 400 });
  }
  const r = await setDeliveryRadiusM(user, body.delivery_radius_m);
  if (!r.ok) return Response.json({ error: r.reason }, { status: r.status });
  return Response.json(r);
}
