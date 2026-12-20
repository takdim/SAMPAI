"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { KELURAHAN, KOTA_CENTER, kelurahanByName } from "@/lib/seed/kelurahan";
import type { Kelurahan } from "@/lib/domain/types";

export type KelurahanOption = {
  id: string;
  name: string;
  kecamatan: string;
  office_lat?: number | null;
  office_lng?: number | null;
};

const DEMO_KEL_KEY = "sampai:demo-kelurahan-v1";

export const SEED_KELURAHAN_OPTIONS: KelurahanOption[] = KELURAHAN.map((k) => ({
  id: k.id,
  name: k.name,
  kecamatan: k.kecamatan,
  office_lat: k.office.lat,
  office_lng: k.office.lng,
}));

export function slugKelurahan(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "kelurahan";
}

export function loadDemoKelurahan(): KelurahanOption[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DEMO_KEL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is KelurahanOption =>
        Boolean(x && typeof x.id === "string" && typeof x.name === "string" && typeof x.kecamatan === "string"),
    );
  } catch {
    return [];
  }
}

export function saveDemoKelurahan(item: KelurahanOption): { ok: true; list: KelurahanOption[] } | { ok: false; reason: string } {
  const existing = [...SEED_KELURAHAN_OPTIONS, ...loadDemoKelurahan()];
  const dup = existing.find((k) => k.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  if (dup) return { ok: false, reason: `Kelurahan "${dup.name}" sudah terdaftar.` };
  const nextCustom = [...loadDemoKelurahan(), item];
  try {
    window.localStorage.setItem(DEMO_KEL_KEY, JSON.stringify(nextCustom));
  } catch {
    // Abaikan bila penyimpanan lokal penuh.
  }
  return { ok: true, list: [...SEED_KELURAHAN_OPTIONS, ...nextCustom] };
}

export function toKelurahanObj(opt: KelurahanOption | undefined | null): Kelurahan {
  if (!opt) return KELURAHAN[0];
  const seed = kelurahanByName(opt.name);
  const office =
    typeof opt.office_lat === "number" && Number.isFinite(opt.office_lat) &&
    typeof opt.office_lng === "number" && Number.isFinite(opt.office_lng)
      ? { lat: opt.office_lat, lng: opt.office_lng }
      : seed?.office ?? KOTA_CENTER;
  return {
    id: opt.id,
    name: opt.name,
    kecamatan: opt.kecamatan || seed?.kecamatan || "-",
    office,
    posko: seed?.posko ?? [office],
  };
}

export function findDemoOrSeedKelurahan(name: string): Kelurahan | null {
  const seed = kelurahanByName(name);
  if (seed) return seed;
  const target = name.trim().toLowerCase();
  const custom = loadDemoKelurahan().find((k) => k.name.trim().toLowerCase() === target);
  return custom ? toKelurahanObj(custom) : null;
}

export function useKelurahanOptions(mode: "demo" | "server" | string | null | undefined) {
  const [list, setList] = useState<KelurahanOption[]>(SEED_KELURAHAN_OPTIONS);
  const [source, setSource] = useState<"mysql" | "seed">("seed");

  const refresh = useCallback(async () => {
    if (mode !== "server") {
      const custom = loadDemoKelurahan();
      setList([...SEED_KELURAHAN_OPTIONS, ...custom]);
      setSource("seed");
      return;
    }
    try {
      const res = await fetch("/api/kelurahan", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { kelurahan?: KelurahanOption[]; source?: "mysql" | "seed" };
      if (Array.isArray(data.kelurahan) && data.kelurahan.length > 0) {
        setList(data.kelurahan);
        setSource(data.source === "mysql" ? "mysql" : "seed");
      }
    } catch {
      // Tetap pakai daftar yang sudah ada bila koneksi bermasalah.
    }
  }, [mode]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const kecamatanList = useMemo(
    () =>
      [...new Set(list.map((k) => k.kecamatan).filter((x) => x && x !== "-"))].sort((a, b) =>
        a.localeCompare(b, "id"),
      ),
    [list],
  );

  const byName = useCallback(
    (name: string): Kelurahan | undefined => {
      const target = name.trim().toLowerCase();
      const found = list.find((k) => k.name.trim().toLowerCase() === target);
      if (found) return toKelurahanObj(found);
      return kelurahanByName(name);
    },
    [list],
  );

  return { kelurahanList: list, kecamatanList, source, refresh, byName };
}
