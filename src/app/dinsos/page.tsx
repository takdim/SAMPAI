"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useAppData } from "@/lib/app-context";
import { computeKpis, perKelurahan, type KelurahanHealth } from "@/lib/domain/kpi";
import { isDelayed, ANOMALY_TYPE_LABEL } from "@/lib/domain/rules";
import { formatAngka, formatPersen, formatWita, persen } from "@/lib/domain/format";
import { normalizePackageCode } from "@/lib/domain/codes";
import { blurPoint } from "@/lib/domain/location";
import { KOTA_CENTER } from "@/lib/seed/kelurahan";
import { useKelurahanOptions } from "@/lib/use-kelurahan";
import { PageHeader } from "@/components/dinsos/PageHeader";
import { PackageTrailDialog } from "@/components/dinsos/PackageTrailDialog";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/States";
import type { MapCluster, MapPoint } from "@/components/MapView";

const MapView = dynamic(() => import("@/components/MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center rounded-lg border border-border bg-primary-soft text-body-md text-muted">Memuat peta…</div>,
});

const HEALTH: Record<KelurahanHealth, { label: string; tone: "danger" | "warning" | "success"; icon: "warning" | "schedule" | "check_circle" }> = {
  ANOMALI: { label: "Ada kejanggalan", tone: "danger", icon: "warning" },
  PANTAU: { label: "Pantau", tone: "warning", icon: "schedule" },
  NORMAL: { label: "Normal", tone: "success", icon: "check_circle" },
};

export default function RingkasanPage() {
  const { snapshot, anomalies, now, mode } = useAppData();
  const { kelurahanList, kecamatanList, byName: kelByName } = useKelurahanOptions(mode);
  const logs = snapshot.logs;
  const kecOf = useMemo(() => {
    const map = new Map(kelurahanList.map((k) => [k.name.toLowerCase(), k.kecamatan]));
    for (const p of snapshot.packages) {
      if (p.kelurahan && p.kecamatan && !map.has(p.kelurahan.toLowerCase())) {
        map.set(p.kelurahan.toLowerCase(), p.kecamatan);
      }
    }
    return (name: string) => map.get(name.toLowerCase()) ?? "-";
  }, [kelurahanList, snapshot.packages]);
  const kpi = useMemo(() => computeKpis(snapshot.packages, anomalies, now), [snapshot.packages, anomalies, now]);
  const rows = useMemo(() => perKelurahan(snapshot.packages, anomalies, kecOf, now), [snapshot.packages, anomalies, kecOf, now]);
  const openAnomalies = anomalies.filter((a) => a.status !== "RESOLVED");
  const focus = openAnomalies[0];

  // Pengumuman perubahan langsung (aria-live) + sorotan singkat pada angka tersalurkan
  const [live, setLive] = useState("");
  const [flash, setFlash] = useState(false);
  const prevDelivered = useRef<number | null>(null);
  const openedAt = useRef(Date.now());
  useEffect(() => {
    // Hanya umumkan bukti terima yang terjadi setelah dashboard dibuka, bukan data awal yang baru dimuat
    if (snapshot.packages.length === 0) return;
    const latest = [...snapshot.packages].filter((p) => p.status === "DITERIMA_WARGA").sort((a, b) => (b.delivery_proof?.timestamp ?? 0) - (a.delivery_proof?.timestamp ?? 0))[0];
    const isNew = (latest?.delivery_proof?.timestamp ?? 0) >= openedAt.current - 10_000;
    if (prevDelivered.current !== null && kpi.delivered > prevDelivered.current && isNew) {
      setLive(`Paket ${latest?.id ?? ""} diterima warga pukul ${formatWita(latest?.delivery_proof?.timestamp ?? Date.now())}. Tersalurkan kini ${formatPersen(kpi.delivered, kpi.total)}.`);
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 2500);
      prevDelivered.current = kpi.delivered;
      return () => clearTimeout(t);
    }
    prevDelivered.current = kpi.delivered;
  }, [kpi.delivered, kpi.total, snapshot.packages]);

  // Filter tabel
  const [kec, setKec] = useState("");
  const [kel, setKel] = useState("");
  const [health, setHealth] = useState<"" | KelurahanHealth>("");
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [trail, setTrail] = useState<string | null>(null);

  const filtered = rows
    .filter((r) => (!kec || r.kecamatan === kec) && (!kel || r.kelurahan === kel) && (!health || r.health === health))
    .sort((a, b) => {
      const rank = { ANOMALI: 0, PANTAU: 1, NORMAL: 2 } as const;
      return rank[a.health] - rank[b.health] || a.delivered / a.total - b.delivered / b.total;
    });

  // Titik peta
  const { points, clusters, mapCenter } = useMemo(() => {
    const anomalyIds = new Set(openAnomalies.flatMap((a) => a.affected_package_ids));
    const lastLog = new Map<string, { lat: number | null; lng: number | null }>();
    for (const l of logs) lastLog.set(l.package_id, l);
    const pts: MapPoint[] = [];
    for (const p of snapshot.packages) {
      if (kel && p.kelurahan !== kel) continue;
      if (kec && p.kecamatan !== kec) continue;
      if (p.status === "DITERIMA_WARGA" && p.delivery_proof) {
        // Bukti terima diambil di depan rumah: dibulatkan ke grid ±200 m agar rumah tidak bisa dilacak dari peta ringkasan.
        const b = blurPoint(p.delivery_proof);
        pts.push({ id: p.id, lat: b.lat, lng: b.lng, tone: anomalyIds.has(p.id) ? "anomaly" : "normal", label: `${p.id} · diterima ${formatWita(p.delivery_proof.timestamp)}` });
      } else if (isDelayed(p, now)) {
        const l = lastLog.get(p.id);
        if (l?.lat != null && l.lng != null) pts.push({ id: p.id, ...blurPoint({ lat: l.lat, lng: l.lng }), tone: "late", label: `${p.id} · terlambat` });
      }
    }
    const cls: MapCluster[] = openAnomalies
      .filter((a) => a.type === "GPS_CLUSTER" && a.center && (!kel || a.kelurahan === kel))
      .map((a) => ({ id: a.id, lat: a.center!.lat, lng: a.center!.lng, count: a.affected_package_ids.length, label: `Kel. ${a.kelurahan}: ${a.affected_package_ids.length} paket di 1 titik GPS` }));
    const k = kel ? kelByName(kel) : null;
    return { points: pts, clusters: cls, mapCenter: k ? k.office : KOTA_CENTER };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.packages, logs, anomalies, kel, kec, now, kelByName]);

  return (
    <div>
      <PageHeader
        title="Ringkasan penyaluran"
        desc={
          <span className="inline-flex flex-wrap items-center gap-2">
            Triwulan IV 2026 · Kota Makassar · {mode === "server" ? "pembaruan tiap 3 detik dari server MySQL" : "pembaruan langsung dari Mode Demo"}
          </span>
        }
        actions={
          <ButtonLink href="/dinsos/laporan" variant="secondary" icon="download">
            Unduh laporan
          </ButtonLink>
        }
      />

      <p className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-primary-soft px-4 py-3 text-body-md text-on-primary-soft">
        <Icon name="info" size={18} className="mt-0.5 shrink-0" />
        <span>
          <strong>Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai.</strong>{" "}
          Penentuan kelayakan penerima dilakukan oleh Perlinsos Digital (Kemensos). Dashboard ini mengelola penyaluran dari daftar penerima dari Perlinsos (data simulasi).
        </span>
      </p>

      <p className="sr-only" aria-live="polite" role="status">
        {live}
      </p>

      {/* Fokus layar: kejanggalan yang perlu ditindaklanjuti */}
      {focus ? (
        <section aria-labelledby="fokus" className="mb-6 flex flex-col gap-3 rounded-xl border border-danger/50 bg-danger-soft p-5 text-on-danger-soft md:flex-row md:items-center">
          <Icon name="warning" size={32} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-label-sm">
              Perlu tindakan · {ANOMALY_TYPE_LABEL[focus.type]} · {focus.severity === "HIGH" ? "prioritas tinggi" : "prioritas sedang"}
            </p>
            <h2 id="fokus" className="text-headline-md">
              {focus.rule_summary}
            </h2>
            {openAnomalies.length > 1 && <p className="text-body-md">dan {openAnomalies.length - 1} kejanggalan lain belum selesai ditangani.</p>}
          </div>
          <ButtonLink href={`/dinsos/anomali?id=${encodeURIComponent(focus.id)}`} variant="danger" icon="policy">
            Tinjau kejanggalan
          </ButtonLink>
        </section>
      ) : (
        <section className="mb-6 flex items-center gap-3 rounded-xl border border-success/40 bg-success-soft p-4 text-on-success-soft">
          <Icon name="task_alt" size={24} />
          <p className="text-body-lg">Tidak ada kejanggalan terbuka. Semua temuan sudah ditindaklanjuti.</p>
        </section>
      )}

      {/* Angka utama: tersalurkan paling menonjol, sisanya pendukung */}
      <section aria-label="Angka utama" className="mb-6 grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className={`rounded-xl border bg-surface p-5 transition-colors duration-200 ${flash ? "border-success bg-success-soft" : "border-border"}`}>
          <p className="text-label-lg text-muted">Tersalurkan ke warga</p>
          <p className="font-display text-display-lg text-navy">{formatPersen(kpi.delivered, kpi.total)}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-soft" aria-hidden="true">
            <div className="h-full bg-primary" style={{ width: `${persen(kpi.delivered, kpi.total)}%` }} />
          </div>
          <p className="mt-2 text-body-md text-muted">
            {formatAngka(kpi.delivered)} dari {formatAngka(kpi.total)} paket · {formatAngka(kpi.inWarehouse)} masih di gudang
          </p>
        </div>
        <Link href="/dinsos/terlambat" className="group rounded-xl border border-border bg-surface p-5 hover:border-primary">
          <p className="flex items-center gap-1 text-label-lg text-muted">
            <Icon name="schedule" size={18} /> Paket terlambat
          </p>
          <p className="font-display text-headline-lg text-on-warning-soft">{formatAngka(kpi.delayed)}</p>
          <p className="text-body-md text-muted">Lebih dari 24 jam di satu tahap</p>
          <span className="mt-2 inline-block text-label-lg text-primary group-hover:underline">Lihat daftar</span>
        </Link>
        <Link href="/dinsos/anomali" className="group rounded-xl border border-border bg-surface p-5 hover:border-primary">
          <p className="flex items-center gap-1 text-label-lg text-muted">
            <Icon name="policy" size={18} /> Kejanggalan terbuka
          </p>
          <p className="font-display text-headline-lg text-danger-strong">{formatAngka(kpi.anomaliesOpen)}</p>
          <p className="text-body-md text-muted">
            {kpi.anomalyBreakdown.gps} klaster GPS · {kpi.anomalyBreakdown.photo} foto meragukan
            {kpi.anomalyBreakdown.other ? ` · ${kpi.anomalyBreakdown.other} lainnya` : ""}
          </p>
          <span className="mt-2 inline-block text-label-lg text-primary group-hover:underline">Tinjau</span>
        </Link>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="flex items-center gap-1 text-label-lg text-muted">
            <Icon name="elderly" size={18} /> Antar ke rumah lansia & disabilitas
          </p>
          <p className="font-display text-headline-lg text-navy">{formatPersen(kpi.priorityScheduled, kpi.priorityTotal)}</p>
          <p className="text-body-md text-muted">
            {formatAngka(kpi.priorityScheduled)} dari {formatAngka(kpi.priorityTotal)} penerima prioritas masuk jadwal antar rumah · {formatAngka(kpi.priorityDelivered)} sudah diterima
          </p>
        </div>
      </section>

      {/* Peta + daftar klaster */}
      <section aria-labelledby="peta" className="mb-8 grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-2">
          <h2 id="peta" className="text-headline-md">
            Titik serah terima{kel ? ` · Kel. ${kel}` : " · Kota Makassar"}
          </h2>
          <MapView points={points} clusters={clusters} center={mapCenter} zoom={kel ? 15 : 12} label="Peta titik serah terima paket bansos" className="h-[420px]" onClusterClick={(id) => (window.location.href = `/dinsos/anomali?id=${encodeURIComponent(id)}`)} />
          <ul className="flex flex-wrap gap-4 text-body-md" aria-label="Keterangan peta">
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border border-[#005233] bg-success" aria-hidden="true" /> Diterima normal</li>
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border border-[#5C4200] bg-warning" aria-hidden="true" /> Terlambat (posisi terakhir)</li>
            <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border border-[#93000A] bg-danger" aria-hidden="true" /> Bagian dari kejanggalan</li>
          </ul>
          <p className="flex items-start gap-2 text-body-md text-muted">
            <Icon name="lock" size={16} className="mt-0.5 shrink-0" /> Titik dibulatkan ke kotak ±200 m sehingga rumah penerima tidak bisa dikenali. Lokasi persis hanya ada di menu Penerima dan tercatat di log akses.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-title-md">Klaster GPS mencurigakan</h2>
          {clusters.length === 0 ? (
            <p className="text-body-md text-muted">Tidak ada klaster terbuka di wilayah ini.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {clusters.map((c) => (
                <li key={c.id}>
                  <Link href={`/dinsos/anomali?id=${encodeURIComponent(c.id)}`} className="flex min-h-12 items-center gap-3 rounded-lg border border-danger/40 bg-surface p-3 hover:bg-danger-soft">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-danger-strong font-display text-label-lg text-white">{c.count}</span>
                    <span className="text-body-md">{c.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-body-md text-muted">
            Aturan: minimal 5 paket diterima dalam radius 15 m dalam 60 menit, kecuali di posko resmi.
          </p>
        </div>
      </section>

      {/* Tabel per kelurahan */}
      <section aria-labelledby="kelurahan">
        <h2 id="kelurahan" className="text-headline-md">Realisasi per kelurahan</h2>
        <div className="mt-3 grid gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-4">
          <Field label="Kecamatan">
            {(p) => (
              <Select {...p} value={kec} onChange={(e) => { setKec(e.target.value); setKel(""); }}>
                <option value="">Semua kecamatan</option>
                {kecamatanList.map((k) => <option key={k}>{k}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Kelurahan">
            {(p) => (
              <Select {...p} value={kel} onChange={(e) => setKel(e.target.value)}>
                <option value="">Semua kelurahan</option>
                {kelurahanList.filter((k) => !kec || k.kecamatan === kec).map((k) => <option key={k.id} value={k.name}>{k.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Status">
            {(p) => (
              <Select {...p} value={health} onChange={(e) => setHealth(e.target.value as KelurahanHealth | "")}>
                <option value="">Semua status</option>
                <option value="ANOMALI">Ada kejanggalan</option>
                <option value="PANTAU">Pantau</option>
                <option value="NORMAL">Normal</option>
              </Select>
            )}
          </Field>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const c = normalizePackageCode(code);
              if (!c) return setCodeError("Format: PKT-XXXX-XX");
              if (!snapshot.packages.some((p) => p.id === c)) return setCodeError(`${c} tidak ditemukan`);
              setCodeError(null);
              setTrail(c);
            }}
            className="flex items-end gap-2"
          >
            <div className="flex-1">
              <Field label="Cari kode paket" error={codeError}>
                {(p) => <TextInput {...p} value={code} onChange={(e) => setCode(e.target.value)} placeholder="PKT-XXXX-XX" className="font-mono uppercase" />}
              </Field>
            </div>
            <Button type="submit" variant="secondary" icon="search" aria-label="Cari jejak paket" className={codeError ? "mb-7" : ""} />
          </form>
        </div>

        {filtered.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="Tidak ada kelurahan yang cocok" action={<Button variant="secondary" onClick={() => { setKec(""); setKel(""); setHealth(""); }}>Hapus semua saringan</Button>}>
              Saringan saat ini tidak menyisakan kelurahan.
            </EmptyState>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full min-w-[720px] text-left text-body-md">
              <caption className="sr-only">Realisasi penyaluran per kelurahan, diurutkan dari yang paling perlu perhatian</caption>
              <thead className="border-b border-border bg-background text-label-sm text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3">Kelurahan</th>
                  <th scope="col" className="px-4 py-3">Realisasi</th>
                  <th scope="col" className="px-4 py-3 text-right">Terlambat</th>
                  <th scope="col" className="px-4 py-3 text-right">Kejanggalan</th>
                  <th scope="col" className="px-4 py-3 text-right">Sanggah aktif</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((r) => {
                  const h = HEALTH[r.health];
                  return (
                    <tr key={r.kelurahan}>
                      <th scope="row" className="px-4 py-3 font-semibold">
                        <button type="button" onClick={() => setKel(r.kelurahan)} className="min-h-10 text-left hover:text-primary hover:underline">
                          Kel. {r.kelurahan}
                        </button>
                        <span className="block text-label-sm font-normal text-muted">Kec. {r.kecamatan}</span>
                      </th>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="w-14 font-semibold tabular-nums">{formatPersen(r.delivered, r.total)}</span>
                          <span className="h-2 w-28 overflow-hidden rounded-full bg-primary-soft" aria-hidden="true">
                            <span className="block h-full bg-primary" style={{ width: `${persen(r.delivered, r.total)}%` }} />
                          </span>
                          <span className="text-muted">{formatAngka(r.delivered)}/{formatAngka(r.total)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatAngka(r.delayed)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatAngka(r.anomalies)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatAngka(r.disputes)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={h.tone} icon={h.icon}>{h.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-body-md text-muted">&quot;Pantau&quot;: realisasi di bawah 85% atau paket terlambat di atas 3%.</p>
      </section>

      <PackageTrailDialog packageId={trail} onClose={() => setTrail(null)} />
    </div>
  );
}
