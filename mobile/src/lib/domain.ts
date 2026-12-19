import { Linking, Platform } from "react-native";
import type {
  AppUser,
  GeoPoint,
  Package,
  PackageStatus,
  RecipientLocation,
  Role,
  Stage,
} from "../types";

export const RADIUS_ANTAR_M = 50;
export const MAX_RESCHEDULE = 2;
export const DELAY_THRESHOLD_MS = 24 * 3_600_000;

export const STATUS_LABEL: Record<PackageStatus, string> = {
  TERVALIDASI: "Daftar penerima dari Perlinsos (data simulasi)",
  KELUAR_GUDANG: "Keluar gudang",
  DI_KELURAHAN: "Di kantor kelurahan",
  DALAM_PENGANTARAN: "Dalam pengantaran",
  DIJADWALKAN_ULANG: "Dijadwalkan ulang",
  DITERIMA_WARGA: "Diterima warga",
};

export const ROLE_LABEL: Record<Role, string> = {
  petugas_gudang: "Petugas Gudang",
  petugas_kelurahan: "Petugas Kelurahan",
  agen_perlinsos: "Agen Perlinsos",
  admin_dinsos: "Admin Dinsos",
};

export const STAGE_LABEL: Record<Stage, string> = {
  VALIDASI: "Daftar penerima dari Perlinsos (data simulasi)",
  GUDANG: "Gudang",
  KELURAHAN: "Kelurahan",
  AGEN: "Petugas antar",
  WARGA: "Warga",
};

const EARTH_RADIUS_M = 6_371_000;

export function distanceM(a: GeoPoint, b: GeoPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export function formatJarak(meter: number): string {
  if (!Number.isFinite(meter) || meter < 0) return "0 m";
  if (meter < 1000) return `${Math.round(meter)} m`;
  return `${(meter / 1000).toFixed(1).replace(".", ",")} km`;
}

export function checkDeliveryDistance(
  home: Pick<RecipientLocation, "lat" | "lng"> | null | undefined,
  point: GeoPoint,
  radiusM = RADIUS_ANTAR_M,
): { ok: true; meter: number | null } | { ok: false; meter: number; reason: string } {
  if (!home) return { ok: true, meter: null };
  const meter = Math.round(distanceM(home, point));
  if (meter <= radiusM) return { ok: true, meter };
  return {
    ok: false,
    meter,
    reason: `Posisi Anda ${formatJarak(meter)} dari rumah penerima (batas ${radiusM} m). Mendekatlah ke lokasi rumah terlebih dahulu.`,
  };
}

export function nearestNeighborOrder<T extends { id: string; lat: number; lng: number }>(
  start: GeoPoint,
  points: T[],
): string[] {
  const rem = [...points];
  const out: string[] = [];
  let cur = start;
  while (rem.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < rem.length; i++) {
      const d = distanceM(cur, rem[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [picked] = rem.splice(bestIdx, 1);
    out.push(picked.id);
    cur = picked;
  }
  return out;
}

export function routeLengthM(start: GeoPoint | null, stops: GeoPoint[]): number {
  if (!start || stops.length === 0) return 0;
  let total = 0;
  let prev = start;
  for (const s of stops) {
    total += distanceM(prev, s);
    prev = s;
  }
  return total;
}

export function normalizePackageCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const m = s.match(/(?:PKT)?([A-Z0-9]{4})([A-Z0-9]{2})$/);
  if (!m) {
    const embedded = input.toUpperCase().match(/PKT[-\s]?([A-Z0-9]{4})[-\s]?([A-Z0-9]{2})/);
    return embedded ? `PKT-${embedded[1]}-${embedded[2]}` : null;
  }
  return `PKT-${m[1]}-${m[2]}`;
}

export function witaDateKey(epochMs: number): string {
  // WITA = UTC+8
  const d = new Date(epochMs + 8 * 3_600_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function formatDateKey(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m || !d) return key;
  return `${d} ${MONTHS_ID[m - 1] ?? m} ${y}`;
}

export function formatWita(epochMs: number): string {
  const d = new Date(epochMs + 8 * 3_600_000);
  const day = d.getUTCDate();
  const mon = MONTHS_ID[d.getUTCMonth()] ?? "";
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${day} ${mon}, ${hh}.${mm} WITA`;
}

export function formatDurasi(ms: number): string {
  const hours = Math.max(0, Math.floor(ms / 3_600_000));
  if (hours < 24) return `${hours} jam`;
  const days = Math.floor(hours / 24);
  const rem = hours % 24;
  return rem ? `${days} hari ${rem} jam` : `${days} hari`;
}

export function isDelayed(pkg: Package, now: number): boolean {
  if (pkg.status === "DITERIMA_WARGA") return false;
  return now - pkg.stage_entered_at > DELAY_THRESHOLD_MS;
}

export interface HandoverPlan {
  to: PackageStatus;
  from_stage: Stage;
  to_stage: Stage;
  route: string;
  action: string;
}

export type PlanResult = { ok: true; plan: HandoverPlan } | { ok: false; reason: string };

export function planHandover(pkg: Package, user: AppUser): PlanResult {
  const kel = `Kel. ${pkg.kelurahan}`;
  switch (user.role) {
    case "petugas_gudang":
      if (pkg.status === "TERVALIDASI") {
        return {
          ok: true,
          plan: {
            to: "KELUAR_GUDANG",
            from_stage: "GUDANG",
            to_stage: "KELURAHAN",
            route: `Gudang -> ${kel}`,
            action: "Berangkatkan ke kelurahan",
          },
        };
      }
      return { ok: false, reason: `Paket sudah keluar gudang (status: ${STATUS_LABEL[pkg.status]}).` };
    case "petugas_kelurahan":
      if (user.kelurahan && user.kelurahan !== pkg.kelurahan) {
        return { ok: false, reason: `Paket ini untuk ${kel}, bukan Kel. ${user.kelurahan}.` };
      }
      if (pkg.status === "KELUAR_GUDANG") {
        return {
          ok: true,
          plan: {
            to: "DI_KELURAHAN",
            from_stage: "GUDANG",
            to_stage: "KELURAHAN",
            route: `Gudang -> ${kel}`,
            action: "Terima paket di kelurahan",
          },
        };
      }
      if (pkg.status === "TERVALIDASI") {
        return { ok: false, reason: "Paket belum dipindai keluar oleh petugas gudang." };
      }
      return { ok: false, reason: `Paket sudah melewati kelurahan (status: ${STATUS_LABEL[pkg.status]}).` };
    case "agen_perlinsos":
      if (user.kelurahan && user.kelurahan !== pkg.kelurahan) {
        return { ok: false, reason: `Paket ini untuk ${kel}, bukan wilayah tugas Anda (Kel. ${user.kelurahan}).` };
      }
      if (pkg.status === "DI_KELURAHAN") {
        return {
          ok: true,
          plan: {
            to: "DALAM_PENGANTARAN",
            from_stage: "KELURAHAN",
            to_stage: "AGEN",
            route: `${kel} -> Agen Perlinsos`,
            action: "Ambil paket untuk diantar",
          },
        };
      }
      if (pkg.status === "DALAM_PENGANTARAN" || pkg.status === "DIJADWALKAN_ULANG") {
        return { ok: false, reason: "Paket sudah Anda pegang. Buka dari daftar antar untuk mencatat bukti terima." };
      }
      if (pkg.status === "DITERIMA_WARGA") {
        return { ok: false, reason: "Paket sudah tercatat diterima warga." };
      }
      return { ok: false, reason: "Paket belum sampai di kantor kelurahan." };
    case "admin_dinsos":
      return { ok: false, reason: "Aplikasi mobile ini khusus untuk petugas lapangan." };
  }
}

export function canDeliver(pkg: Package, user: AppUser): PlanResult {
  if (user.role !== "agen_perlinsos") {
    return { ok: false, reason: "Hanya Agen Perlinsos yang mencatat bukti terima." };
  }
  const reverify = pkg.status === "DITERIMA_WARGA" && pkg.has_anomaly;
  if (pkg.status !== "DALAM_PENGANTARAN" && pkg.status !== "DIJADWALKAN_ULANG" && !reverify) {
    return { ok: false, reason: `Paket tidak sedang diantar (status: ${STATUS_LABEL[pkg.status]}).` };
  }
  if (pkg.current_holder_uid && pkg.current_holder_uid !== user.uid) {
    return { ok: false, reason: "Paket ini dipegang petugas antar lain." };
  }
  return {
    ok: true,
    plan: {
      to: "DITERIMA_WARGA",
      from_stage: "AGEN",
      to_stage: "WARGA",
      route: reverify
        ? `Verifikasi ulang -> ${pkg.recipient_masked_name}`
        : `Agen Perlinsos -> ${pkg.recipient_masked_name}`,
      action: reverify ? "Kirim ulang bukti terima" : "Kirim bukti terima",
    },
  };
}

export function canReschedule(pkg: Package, user: AppUser): PlanResult {
  if (pkg.status === "DITERIMA_WARGA") {
    return { ok: false, reason: "Paket sudah tercatat diterima warga." };
  }
  const base = canDeliver(pkg, user);
  if (!base.ok) return base;
  if (pkg.reschedule_count >= MAX_RESCHEDULE) {
    return {
      ok: false,
      reason: `Sudah ${MAX_RESCHEDULE} kali dijadwalkan ulang. Paket menunggu verifikasi kelurahan atau Dinsos.`,
    };
  }
  return {
    ok: true,
    plan: {
      to: "DIJADWALKAN_ULANG",
      from_stage: "AGEN",
      to_stage: "AGEN",
      route: "Kunjungan berikutnya",
      action: "Jadwalkan ulang",
    },
  };
}

export async function openMapNavigation(lat: number, lng: number, label?: string): Promise<void> {
  const query = `${lat},${lng}`;
  const encodedLabel = encodeURIComponent(label || "Rumah Penerima");
  const googleUrl = `https://www.google.com/maps/dir/?api=1&destination=${query}&travelmode=driving`;
  const url = Platform.select({
    ios: `http://maps.apple.com/?daddr=${query}&q=${encodedLabel}`,
    android: `google.navigation:q=${query}`,
    default: googleUrl,
  });
  if (url && (await Linking.canOpenURL(url))) {
    await Linking.openURL(url);
    return;
  }
  await Linking.openURL(googleUrl);
}

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Kontak penerima simulasi untuk kurir (Agen Perlinsos).
 * Sesuai UU PDP, nomor HP asli tidak disimpan permanen di database SAMPAI.
 */
export function buildRecipientContact(
  pkg: Pick<Package, "id" | "item_type" | "kelurahan" | "rt_rw">,
  courierName?: string | null,
) {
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
    message,
    whatsappUrl: `https://wa.me/${waPhone}?text=${encoded}`,
    smsUrl: Platform.OS === "ios" ? `sms:${localPhone}&body=${encoded}` : `sms:${localPhone}?body=${encoded}`,
  };
}

export async function openRecipientWhatsApp(
  pkg: Pick<Package, "id" | "item_type" | "kelurahan" | "rt_rw">,
  courierName?: string | null,
): Promise<void> {
  const c = buildRecipientContact(pkg, courierName);
  await Linking.openURL(c.whatsappUrl);
}

export async function openRecipientSms(
  pkg: Pick<Package, "id" | "item_type" | "kelurahan" | "rt_rw">,
  courierName?: string | null,
): Promise<void> {
  const c = buildRecipientContact(pkg, courierName);
  await Linking.openURL(c.smsUrl);
}
