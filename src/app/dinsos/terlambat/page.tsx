"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAppData } from "@/lib/app-context";
import { delayMs, isDelayed, stageAgeMs } from "@/lib/domain/rules";
import { formatAngka, formatDurasi } from "@/lib/domain/format";
import { STATUS_LABEL } from "@/lib/domain/status";
import type { PackageStatus } from "@/lib/domain/types";
import { useKelurahanOptions } from "@/lib/use-kelurahan";
import { PageHeader } from "@/components/dinsos/PageHeader";
import { PackageTrailDialog } from "@/components/dinsos/PackageTrailDialog";
import { Badge, PackageCode, PriorityBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextInput } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";

const STAGES: PackageStatus[] = ["KELUAR_GUDANG", "DI_KELURAHAN", "DALAM_PENGANTARAN", "DIJADWALKAN_ULANG"];

export default function TerlambatPage() {
  const { snapshot, now, mode } = useAppData();
  const { kelurahanList } = useKelurahanOptions(mode);
  const [kel, setKel] = useState("");
  const [stage, setStage] = useState<"" | PackageStatus>("");
  const [min, setMin] = useState<"24" | "48">("24");
  const [q, setQ] = useState("");
  const [trail, setTrail] = useState<string | null>(null);

  const all = useMemo(() => snapshot.packages.filter((p) => isDelayed(p, now)), [snapshot.packages, now]);
  const rows = all
    .filter((p) => (!kel || p.kelurahan === kel) && (!stage || p.status === stage))
    .filter((p) => min === "24" || stageAgeMs(p, now) > 48 * 3_600_000)
    .filter((p) => !q.trim() || p.id.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (b.priority_home_delivery ? 1 : 0) - (a.priority_home_delivery ? 1 : 0) || delayMs(b, now) - delayMs(a, now));

  const count = (s: PackageStatus) => all.filter((p) => p.status === s).length;

  return (
    <div>
      <PageHeader title="Paket terlambat" desc="Lebih dari 24 jam di satu tahap sejak keluar gudang. Target deteksi di bawah 24 jam." />

      <section aria-label="Ringkasan keterlambatan" className="mb-6 flex flex-wrap gap-x-10 gap-y-4 rounded-xl border border-border bg-surface p-5">
        <div>
          <p className="font-display text-display-sm text-on-warning-soft">{formatAngka(all.length)}</p>
          <p className="text-label-sm text-muted">Total paket terlambat</p>
        </div>
        {STAGES.map((s) => (
          <div key={s}>
            <p className="font-display text-headline-lg text-navy">{formatAngka(count(s))}</p>
            <p className="text-label-sm text-muted">{STATUS_LABEL[s]}</p>
          </div>
        ))}
        <div>
          <p className="font-display text-headline-lg text-navy">{formatAngka(all.filter((p) => p.priority_home_delivery).length)}</p>
          <p className="text-label-sm text-muted">Penerima prioritas</p>
        </div>
      </section>

      <div className="mb-3 grid gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-4">
        <Field label="Kelurahan">
          {(p) => (
            <Select {...p} value={kel} onChange={(e) => setKel(e.target.value)}>
              <option value="">Semua kelurahan</option>
              {kelurahanList.map((k) => <option key={k.id} value={k.name}>{k.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Tahap">
          {(p) => (
            <Select {...p} value={stage} onChange={(e) => setStage(e.target.value as PackageStatus | "")}>
              <option value="">Semua tahap</option>
              {STAGES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Lama di tahap">
          {(p) => (
            <Select {...p} value={min} onChange={(e) => setMin(e.target.value as "24" | "48")}>
              <option value="24">Lebih dari 24 jam</option>
              <option value="48">Lebih dari 48 jam</option>
            </Select>
          )}
        </Field>
        <Field label="Cari kode paket">
          {(p) => <TextInput {...p} value={q} onChange={(e) => setQ(e.target.value)} placeholder="PKT-XXXX-XX" className="font-mono uppercase" />}
        </Field>
      </div>

      {rows.length === 0 ? (
        <EmptyState icon="task_alt" title={all.length === 0 ? "Tidak ada paket terlambat" : "Tidak ada paket yang cocok dengan saringan"} action={all.length ? <Button variant="secondary" onClick={() => { setKel(""); setStage(""); setMin("24"); setQ(""); }}>Hapus saringan</Button> : undefined}>
          {all.length === 0 ? "Semua paket berpindah tahap dalam 24 jam." : "Ubah saringan untuk melihat paket lain."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-[820px] text-left text-body-md">
            <caption className="sr-only">Paket terlambat, prioritas lansia dan disabilitas di atas, lalu yang paling lama</caption>
            <thead className="border-b border-border bg-background text-label-sm text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Lama di tahap</th>
                <th scope="col" className="px-4 py-3">Kode paket</th>
                <th scope="col" className="px-4 py-3">Tahap</th>
                <th scope="col" className="px-4 py-3">Pemegang terakhir</th>
                <th scope="col" className="px-4 py-3">Kelurahan</th>
                <th scope="col" className="px-4 py-3">Penerima</th>
                <th scope="col" className="px-4 py-3"><span className="sr-only">Aksi</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold text-on-warning-soft">{formatDurasi(stageAgeMs(p, now))}</td>
                  <td className="px-4 py-3"><PackageCode code={p.id} size="sm" /></td>
                  <td className="px-4 py-3">{STATUS_LABEL[p.status]}</td>
                  <td className="px-4 py-3">{p.current_holder_name ?? "-"}</td>
                  <td className="px-4 py-3">Kel. {p.kelurahan}</td>
                  <td className="px-4 py-3">
                    <span className="flex flex-wrap items-center gap-2">
                      {p.recipient_masked_name}
                      {p.priority_reason && <PriorityBadge reason={p.priority_reason} />}
                      {p.has_anomaly && (
                        <Link href="/dinsos/anomali" className="hover:underline">
                          <Badge tone="danger" icon="warning">Kejanggalan</Badge>
                        </Link>
                      )}
                      {p.sanggah_aktif && (
                        <Link href="/dinsos/sanggah" className="hover:underline">
                          <Badge tone="info" icon="report">Sanggah aktif</Badge>
                        </Link>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button variant="ghost" onClick={() => setTrail(p.id)} aria-label={`Lihat jejak ${p.id}`}>Jejak</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PackageTrailDialog packageId={trail} onClose={() => setTrail(null)} />
    </div>
  );
}
