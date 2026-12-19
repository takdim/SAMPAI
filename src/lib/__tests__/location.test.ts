import { describe, expect, it } from "vitest";
import {
  blurPoint, canSeeLocation, checkDeliveryDistance, MAX_RADIUS_ANTAR_M, MIN_RADIUS_ANTAR_M, RADIUS_ANTAR_M, inMakassar, locationWarnings, navigationUrl, nearestNeighborOrder, round6, sanitizeDeliveryRadiusM, sanitizeLocationInput, verifyByProof,
} from "@/lib/domain/location";
import { distanceM, offsetM } from "@/lib/domain/geo";
import { generateSeed } from "@/lib/seed/generate";
import { KELURAHAN } from "@/lib/seed/kelurahan";
import { demoUser } from "@/lib/seed/users";
import type { AppUser, Package, RecipientLocation } from "@/lib/domain/types";

const mangasa = KELURAHAN.find((k) => k.name === "Mangasa")!;
const NOW = Date.UTC(2026, 11, 18, 3, 0); // 11.00 WITA

const seed = await generateSeed({ total: 300, now: NOW, salt: "uji" });
const pkg = (over: Partial<Package>): Package => ({ ...seed.packages[0], ...over });
const agen = demoUser("agen_mangasa_01") as AppUser;

describe("validasi lokasi rumah", () => {
  it("batas Kota Makassar", () => {
    expect(inMakassar(mangasa.office)).toBe(true);
    expect(inMakassar({ lat: -5.4, lng: 119.9 })).toBe(false);
  });

  it("dekat kelurahan tanpa peringatan, jauh minta konfirmasi", () => {
    expect(locationWarnings(offsetM(mangasa.office, 300, 200), mangasa)).toEqual([]);
    const w = locationWarnings(offsetM(mangasa.office, 1500, 0), mangasa);
    expect(w).toHaveLength(1);
    expect(w[0].kind).toBe("JAUH_KELURAHAN");
  });

  it("server menolak lokasi kosong dan lokasi janggal yang belum dikonfirmasi", () => {
    expect(sanitizeLocationInput(undefined, mangasa).ok).toBe(false);
    expect(sanitizeLocationInput({ lat: "abc", lng: 1 }, mangasa).ok).toBe(false);
    const jauh = { ...offsetM(mangasa.office, 3000, 0), sumber_lokasi: "geser_peta" };
    expect(sanitizeLocationInput(jauh, mangasa).ok).toBe(false);
    expect(sanitizeLocationInput({ ...jauh, dikonfirmasi: true }, mangasa).ok).toBe(true);
  });

  it("koordinat dibulatkan 6 desimal, teks dipangkas, sumber tak dikenal jadi geser_peta", () => {
    const r = sanitizeLocationInput(
      { lat: mangasa.office.lat + 0.0000001234, lng: mangasa.office.lng, alamat_teks: "  Jl. X  ", patokan: "a".repeat(400), sumber_lokasi: "lainnya", akurasi_meter: 12.6 },
      mangasa,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.lat).toBe(round6(mangasa.office.lat));
    expect(r.value.alamat_teks).toBe("Jl. X");
    expect(r.value.patokan.length).toBeLessThanOrEqual(200);
    expect(r.value.sumber_lokasi).toBe("geser_peta");
    expect(r.value.akurasi_meter).toBe(13);
  });
});

describe("hak baca lokasi", () => {
  it("admin dinsos boleh, petugas gudang & kelurahan tidak", () => {
    const p = pkg({ status: "DALAM_PENGANTARAN", current_holder_uid: "agen_mangasa_01" });
    expect(canSeeLocation(demoUser("dinsos_01") as AppUser, p, NOW)).toBe(true);
    expect(canSeeLocation(demoUser("gudang_01") as AppUser, p, NOW)).toBe(false);
    expect(canSeeLocation(demoUser("kel_mangasa") as AppUser, p, NOW)).toBe(false);
    expect(canSeeLocation(null, p, NOW)).toBe(false);
  });

  it("agen hanya untuk paket yang sedang ia antar", () => {
    expect(canSeeLocation(agen, pkg({ status: "DALAM_PENGANTARAN", current_holder_uid: agen.uid }), NOW)).toBe(true);
    expect(canSeeLocation(agen, pkg({ status: "DIJADWALKAN_ULANG", current_holder_uid: agen.uid }), NOW)).toBe(true);
    expect(canSeeLocation(agen, pkg({ status: "DALAM_PENGANTARAN", current_holder_uid: "agen_tallo_02" }), NOW)).toBe(false);
    expect(canSeeLocation(agen, pkg({ status: "DI_KELURAHAN", current_holder_uid: agen.uid }), NOW)).toBe(false);
  });

  it("paket yang sudah diterima hanya terlihat sampai akhir hari (WITA)", () => {
    const today = pkg({ status: "DITERIMA_WARGA", current_holder_uid: agen.uid, stage_entered_at: NOW - 60_000 });
    const kemarin = pkg({ status: "DITERIMA_WARGA", current_holder_uid: agen.uid, stage_entered_at: NOW - 24 * 3600_000 });
    expect(canSeeLocation(agen, today, NOW)).toBe(true);
    expect(canSeeLocation(agen, kemarin, NOW)).toBe(false);
  });

  it("paket lama yang ditandai kejanggalan tetap terlihat agar agen bisa verifikasi ulang", () => {
    const janggal = pkg({ status: "DITERIMA_WARGA", current_holder_uid: agen.uid, stage_entered_at: NOW - 3 * 24 * 3600_000, has_anomaly: true });
    expect(canSeeLocation(agen, janggal, NOW)).toBe(true);
    expect(canSeeLocation(demoUser("agen_tallo_02") as AppUser, janggal, NOW)).toBe(false);
  });
});

describe("verifikasi, pengaburan, rute", () => {
  const loc = seed.locations.find((l) => !l.lokasi_diverifikasi) as RecipientLocation;

  it("bukti terima ≤ 50 m menandai lokasi terverifikasi", () => {
    expect(verifyByProof(loc, offsetM(loc, 30, 0), NOW)?.lokasi_diverifikasi).toBe(true);
    expect(verifyByProof(loc, offsetM(loc, 80, 0), NOW)).toBeNull();
  });

  it("bukti terima ditolak bila kurir lebih dari batas radius (default 50 m, dapat diatur admin)", () => {
    expect(RADIUS_ANTAR_M).toBe(50);
    expect(checkDeliveryDistance(loc, offsetM(loc, 30, 30)).ok).toBe(true);
    const jauh = checkDeliveryDistance(loc, offsetM(loc, RADIUS_ANTAR_M + 30, 0));
    expect(jauh.ok).toBe(false);
    if (!jauh.ok) expect(jauh.reason).toContain("80 m");
    // Batas kustom dari Admin Dinsos (mis. 120 m)
    expect(checkDeliveryDistance(loc, offsetM(loc, 100, 0), 120).ok).toBe(true);
    expect(checkDeliveryDistance(loc, offsetM(loc, 130, 0), 120).ok).toBe(false);
    // Validasi batas input admin
    expect(sanitizeDeliveryRadiusM(50)).toEqual({ ok: true, value: 50 });
    expect(sanitizeDeliveryRadiusM(MIN_RADIUS_ANTAR_M - 1).ok).toBe(false);
    expect(sanitizeDeliveryRadiusM(MAX_RADIUS_ANTAR_M + 1).ok).toBe(false);
    expect(sanitizeDeliveryRadiusM("abc").ok).toBe(false);
    // Paket tanpa lokasi rumah tidak bisa dibandingkan
    expect(checkDeliveryDistance(null, loc)).toEqual({ ok: true, meter: null });
  });

  it("titik kabur selalu ≤ ±200 m dari aslinya dan sama untuk rumah bertetangga", () => {
    for (let i = 0; i < 50; i++) {
      const p = offsetM(mangasa.office, (i * 37) % 900, (i * 53) % 700);
      expect(distanceM(p, blurPoint(p))).toBeLessThanOrEqual(150);
    }
    const a = blurPoint(offsetM(mangasa.office, 10, 10));
    const b = blurPoint(offsetM(mangasa.office, 20, 15));
    expect(a).toEqual(b);
  });

  it("urutan nearest-neighbor mulai dari titik terdekat", () => {
    const start = mangasa.office;
    const stops = [
      { id: "jauh", ...offsetM(start, 900, 0) },
      { id: "dekat", ...offsetM(start, 100, 0) },
      { id: "tengah", ...offsetM(start, 400, 0) },
    ];
    expect(nearestNeighborOrder(start, stops)).toEqual(["dekat", "tengah", "jauh"]);
    expect(nearestNeighborOrder(start, [])).toEqual([]);
  });

  it("tautan navigasi Google Maps memakai mode roda dua", () => {
    const u = new URL(navigationUrl({ lat: -5.19, lng: 119.43 }));
    expect(u.searchParams.get("api")).toBe("1");
    expect(u.searchParams.get("destination")).toBe("-5.19,119.43");
    expect(u.searchParams.get("travelmode")).toBe("two-wheeler");
  });

  it("seed: semua penerima punya lokasi di Makassar dengan patokan, berlabel simulasi", () => {
    const s = seed;
    expect(s.locations).toHaveLength(s.packages.length);
    expect(s.locations.every((l) => inMakassar(l) && l.patokan.length > 0 && l.simulasi)).toBe(true);
    expect(s.packages.some((p) => "home" in p)).toBe(false);
  });
});
