// Aturan lokasi rumah penerima: validasi, hak akses, pengaburan untuk peta agregat,
// verifikasi saat bukti terima, dan urutan kunjungan. Dipakai klien maupun server.

import { distanceM, offsetM } from "./geo";
import { witaDateKey } from "./format";
import type { AppUser, GeoPoint, Kelurahan, Package, RecipientLocation, SumberLokasi } from "./types";

/** Kotak batas perkiraan Kota Makassar (bukan batas administratif resmi) */
export const MAKASSAR_BOUNDS = { south: -5.235, north: -5.02, west: 119.37, east: 119.56 };
export const KOTA_MAKASSAR_CENTER: GeoPoint = { lat: -5.1477, lng: 119.4327 };
/** Jarak maksimal dari pusat kelurahan sebelum petugas diminta konfirmasi */
export const KELURAHAN_RADIUS_M = 1_000;
/** Akurasi GPS di atas angka ini: petugas diminta merapikan posisi pin */
export const GPS_RAPIKAN_M = 30;
/** Bukti terima dalam radius ini menandai lokasi rumah terverifikasi */
export const VERIFIKASI_RADIUS_M = 50;
/** Bukti terima hanya bisa dikirim bila posisi kurir sedekat ini dengan pin rumah (default, dapat diatur Admin Dinsos) */
export const RADIUS_ANTAR_M = 50;
export const MIN_RADIUS_ANTAR_M = 10;
export const MAX_RADIUS_ANTAR_M = 500;
/** Ukuran grid pengaburan peta agregat */
export const GRID_KABUR_M = 200;

export function sanitizeDeliveryRadiusM(raw: unknown): { ok: true; value: number } | { ok: false; reason: string } {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return { ok: false, reason: `Jarak antar harus berupa angka antara ${MIN_RADIUS_ANTAR_M} m sampai ${MAX_RADIUS_ANTAR_M} m.` };
  }
  const rounded = Math.round(n);
  if (rounded < MIN_RADIUS_ANTAR_M || rounded > MAX_RADIUS_ANTAR_M) {
    return { ok: false, reason: `Jarak antar harus antara ${MIN_RADIUS_ANTAR_M} m sampai ${MAX_RADIUS_ANTAR_M} m.` };
  }
  return { ok: true, value: rounded };
}

export const SUMBER_LABEL: Record<SumberLokasi, string> = {
  gps: "GPS perangkat",
  pencarian: "Pencarian alamat",
  geser_peta: "Geser peta",
};

export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

export function inMakassar(p: GeoPoint): boolean {
  const b = MAKASSAR_BOUNDS;
  return p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east;
}

export type LocationWarning = { kind: "LUAR_KOTA" } | { kind: "JAUH_KELURAHAN"; meter: number; kelurahan: string };

/** Peringatan yang butuh konfirmasi petugas sebelum lokasi disimpan */
export function locationWarnings(p: GeoPoint, kel: Kelurahan): LocationWarning[] {
  const w: LocationWarning[] = [];
  if (!inMakassar(p)) w.push({ kind: "LUAR_KOTA" });
  const d = distanceM(p, kel.office);
  if (d > KELURAHAN_RADIUS_M) w.push({ kind: "JAUH_KELURAHAN", meter: Math.round(d), kelurahan: kel.name });
  return w;
}

export function warningText(w: LocationWarning): string {
  if (w.kind === "LUAR_KOTA") return "Pin berada di luar batas Kota Makassar.";
  const km = (w.meter / 1000).toFixed(1).replace(".", ",");
  return `Pin berjarak ${km} km dari pusat Kel. ${w.kelurahan} (lebih dari 1 km).`;
}

/** Data lokasi yang dikirim formulir. Server memeriksa ulang semuanya. */
export interface LocationInput {
  lat: number;
  lng: number;
  alamat_teks: string;
  patokan: string;
  sumber_lokasi: SumberLokasi;
  akurasi_meter: number | null;
  /** Petugas sudah mengonfirmasi peringatan lokasi untuk kelurahan yang dipilih */
  dikonfirmasi: boolean;
}

const SUMBER: SumberLokasi[] = ["gps", "pencarian", "geser_peta"];
const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Periksa & rapikan input lokasi. Mengembalikan alasan penolakan bila tidak sah. */
export function sanitizeLocationInput(raw: unknown, kel: Kelurahan): { ok: true; value: LocationInput } | { ok: false; reason: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const lat = Number(r.lat);
  const lng = Number(r.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { ok: false, reason: "Lokasi rumah wajib dipilih di peta atau dengan GPS." };
  }
  const sumber = SUMBER.find((s) => s === r.sumber_lokasi) ?? "geser_peta";
  const akurasi = r.akurasi_meter === null || r.akurasi_meter === undefined ? null : Math.max(0, Math.round(Number(r.akurasi_meter) || 0));
  const value: LocationInput = {
    lat: round6(lat),
    lng: round6(lng),
    alamat_teks: clean(r.alamat_teks, 200) || `Lokasi dipilih: ${round6(lat)}, ${round6(lng)}`,
    patokan: clean(r.patokan, 200),
    sumber_lokasi: sumber,
    akurasi_meter: akurasi,
    dikonfirmasi: r.dikonfirmasi === true,
  };
  const warnings = locationWarnings(value, kel);
  if (warnings.length && !value.dikonfirmasi) {
    return { ok: false, reason: `${warnings.map(warningText).join(" ")} Konfirmasi lokasi di peta sebelum menyimpan.` };
  }
  return { ok: true, value };
}

export function buildLocation(
  packageId: string,
  kel: Kelurahan,
  rt: string,
  rw: string,
  input: LocationInput,
  by: string,
  at: number,
): RecipientLocation {
  return {
    package_id: packageId,
    kelurahan: kel.name,
    lat: round6(input.lat),
    lng: round6(input.lng),
    alamat_teks: input.alamat_teks,
    patokan: input.patokan,
    rt,
    rw,
    sumber_lokasi: input.sumber_lokasi,
    akurasi_meter: input.akurasi_meter,
    lokasi_diverifikasi: false,
    diperbarui_oleh: by,
    diperbarui_pada: at,
    simulasi: true,
  };
}

/**
 * Siapa boleh membaca lokasi rumah penerima (pengganti Security Rules):
 * Admin Dinsos, dan agen yang sedang memegang paket itu untuk diantar
 * (termasuk paket yang ia serahkan hari ini, agar titiknya tampil hijau di rute).
 */
export function canSeeLocation(user: AppUser | null, pkg: Package | undefined, now: number): boolean {
  if (!user || !pkg) return false;
  if (user.role === "admin_dinsos") return true;
  if (user.role !== "agen_perlinsos" || pkg.current_holder_uid !== user.uid) return false;
  if (pkg.status === "DALAM_PENGANTARAN" || pkg.status === "DIJADWALKAN_ULANG") return true;
  if (pkg.status !== "DITERIMA_WARGA") return false;
  // Kejanggalan yang ditandai Dinsos: agen harus kembali ke rumah untuk verifikasi ulang bukti terima.
  return pkg.has_anomaly || witaDateKey(pkg.stage_entered_at) === witaDateKey(now);
}

/** Bukti terima di dalam radius 50 m menandai lokasi rumah terverifikasi */
export function verifyByProof(loc: RecipientLocation, proof: GeoPoint, at: number): RecipientLocation | null {
  if (loc.lokasi_diverifikasi || distanceM(loc, proof) > VERIFIKASI_RADIUS_M) return null;
  return { ...loc, lokasi_diverifikasi: true, diperbarui_pada: at };
}

/**
 * Penjaga jarak bukti terima: kurir harus berada di dekat rumah penerima.
 * Dipakai di server (sumber kebenaran), Mode Demo, dan tampilan form. Paket tanpa lokasi rumah tidak bisa dibandingkan.
 */
export function checkDeliveryDistance(
  home: GeoPoint | null | undefined,
  point: GeoPoint,
  radiusM = RADIUS_ANTAR_M,
): { ok: true; meter: number | null } | { ok: false; meter: number; reason: string } {
  if (!home) return { ok: true, meter: null };
  const meter = Math.round(distanceM(home, point));
  if (meter <= radiusM) return { ok: true, meter };
  return {
    ok: false,
    meter,
    reason: `Posisi Anda ${formatJarak(meter)} dari rumah penerima. Bukti terima hanya bisa dikirim dalam ${radiusM} m dari rumah. Datangi rumah penerima lalu perbarui posisi.`,
  };
}

/** Bulatkan titik ke grid ±200 m untuk peta agregat (titik rumah tidak pernah tampil persis) */
export function blurPoint(p: GeoPoint, gridM = GRID_KABUR_M): GeoPoint {
  const dLat = gridM / 111_320;
  const lat = Math.round(p.lat / dLat) * dLat;
  const dLng = gridM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const lng = Math.round(p.lng / dLng) * dLng;
  return { lat: round6(lat), lng: round6(lng) };
}

/** Urutan kunjungan nearest-neighbor dari posisi awal (tanpa API berbayar) */
export function nearestNeighborOrder<T extends GeoPoint & { id: string }>(start: GeoPoint, stops: T[]): string[] {
  const left = [...stops];
  const order: string[] = [];
  let cur = start;
  while (left.length) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < left.length; i++) {
      const d = distanceM(cur, left[i]);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const [next] = left.splice(best, 1);
    order.push(next.id);
    cur = next;
  }
  return order;
}

/** Total jarak garis lurus sepanjang urutan (meter) */
export function routeLengthM(start: GeoPoint | null, points: GeoPoint[]): number {
  let total = 0;
  let cur = start;
  for (const p of points) {
    if (cur) total += distanceM(cur, p);
    cur = p;
  }
  return total;
}

/** Tautan navigasi Google Maps (tanpa biaya API) */
export function navigationUrl(p: GeoPoint): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${round6(p.lat)},${round6(p.lng)}&travelmode=two-wheeler`;
}

export function formatJarak(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

/** Titik acak dalam radius tertentu dari pusat (untuk data simulasi) */
export function scatter(center: GeoPoint, rand: () => number, minM: number, maxM: number): GeoPoint {
  const angle = rand() * Math.PI * 2;
  const radius = minM + rand() * (maxM - minM);
  return offsetM(center, Math.cos(angle) * radius, Math.sin(angle) * radius);
}
