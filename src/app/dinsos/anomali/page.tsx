"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAppData } from "@/lib/app-context";
import { ANOMALY_TYPE_LABEL, isDelayed } from "@/lib/domain/rules";
import { formatKoordinat, formatTanggal, formatWaktuLengkap, formatWita } from "@/lib/domain/format";
import { useKelurahanOptions } from "@/lib/use-kelurahan";
import type { Anomaly, AnomalyAction, AnomalyStatus, AnomalyType } from "@/lib/domain/types";
import { PageHeader } from "@/components/dinsos/PageHeader";
import { PackageTrailDialog } from "@/components/dinsos/PackageTrailDialog";
import { Badge, PackageCode } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, LoadingState } from "@/components/ui/States";

const MapView = dynamic(() => import("@/components/MapView").then((m) => m.MapView), { ssr: false });

const STATUS: Record<AnomalyStatus, { label: string; tone: "danger" | "warning" | "info" | "success" }> = {
  OPEN: { label: "Belum ditangani", tone: "danger" },
  INVESTIGATING: { label: "Verifikasi ulang", tone: "warning" },
  ESCALATED: { label: "Dieskalasi ke audit lapangan", tone: "info" },
  RESOLVED: { label: "Selesai", tone: "success" },
};

const ACTION_LABEL: Record<AnomalyAction["action"], string> = {
  VERIFIKASI_ULANG: "Minta verifikasi ulang petugas",
  ESKALASI: "Eskalasi ke audit lapangan",
  SELESAI: "Tandai selesai",
  DIBUKA: "Dibuka",
};

export default function AnomaliPage() {
  return (
    <Suspense fallback={<LoadingState what="kejanggalan" />}>
      <Anomali />
    </Suspense>
  );
}

function Anomali() {
  const { anomalies, mode } = useAppData();
  const { kelurahanList } = useKelurahanOptions(mode);
  const params = useSearchParams();
  const router = useRouter();
  const [showResolved, setShowResolved] = useState(false);
  const [kel, setKel] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | AnomalyType>("");
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const list = anomalies
    .filter((a) => showResolved || a.status !== "RESOLVED")
    .filter((a) => (!kel || a.kelurahan === kel) && (!typeFilter || a.type === typeFilter))
    .filter((a) => !query || a.rule_summary.toLowerCase().includes(query) || a.affected_package_ids.some((id) => id.toLowerCase().includes(query)));
  const selectedId = params.get("id") ?? list[0]?.id ?? null;
  const selected = anomalies.find((a) => a.id === selectedId) ?? null;

  return (
    <div>
      <PageHeader title="Kejanggalan penyaluran" desc="Hasil aturan geospasial dan pemeriksaan foto bukti. Ringkasan disusun Gemini untuk dibaca cepat." />
      <div className="mb-4 grid gap-3 rounded-lg border border-border bg-surface p-4 md:grid-cols-3">
        <Field label="Kelurahan">
          {(p) => (
            <Select {...p} value={kel} onChange={(e) => setKel(e.target.value)}>
              <option value="">Semua kelurahan</option>
              {kelurahanList.map((k) => <option key={k.id} value={k.name}>{k.name}</option>)}
            </Select>
          )}
        </Field>
        <Field label="Jenis kejanggalan">
          {(p) => (
            <Select {...p} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as "" | AnomalyType)}>
              <option value="">Semua jenis</option>
              {(Object.keys(ANOMALY_TYPE_LABEL) as AnomalyType[]).map((t) => (
                <option key={t} value={t}>{ANOMALY_TYPE_LABEL[t]}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Cari kode paket atau temuan">
          {(p) => <TextInput {...p} value={q} onChange={(e) => setQ(e.target.value)} placeholder="PKT-XXXX-XX atau kata kunci" />}
        </Field>
      </div>
      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <section aria-labelledby="daftar-anomali" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="daftar-anomali" className="text-title-md">
              {showResolved ? "Semua" : "Terbuka"} ({list.length})
            </h2>
            <label className="flex min-h-12 items-center gap-2 text-body-md">
              <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} className="h-5 w-5 accent-[#1e5bef]" />
              Tampilkan yang selesai
            </label>
          </div>
          {list.length === 0 ? (
            <EmptyState icon="task_alt" title="Tidak ada kejanggalan terbuka">Semua temuan sudah ditandai selesai. Centang &quot;Tampilkan yang selesai&quot; untuk melihat riwayatnya.</EmptyState>
          ) : (
            <ul className="flex flex-col gap-2">
              {list.map((a) => {
                const active = a.id === selected?.id;
                return (
                  <li key={a.id}>
                    <Link
                      href={`/dinsos/anomali?id=${encodeURIComponent(a.id)}`}
                      aria-current={active ? "true" : undefined}
                      className={`flex flex-col gap-1 rounded-lg border p-3 ${active ? "border-navy bg-primary-soft" : "border-border bg-surface hover:border-primary"}`}
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge tone={a.severity === "HIGH" ? "danger" : "warning"}>{a.severity === "HIGH" ? "Tinggi" : "Sedang"}</Badge>
                        <span className="text-label-sm text-muted">{ANOMALY_TYPE_LABEL[a.type]}</span>
                      </span>
                      <span className="text-label-lg">{a.rule_summary}</span>
                      <span className="text-label-sm text-muted">
                        {formatTanggal(a.first_seen_at)} · {formatWita(a.first_seen_at)} · {STATUS[a.status].label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {selected ? <Detail key={selected.id} a={selected} onDone={() => router.replace("/dinsos/anomali")} /> : <EmptyState title="Pilih kejanggalan">Pilih salah satu temuan di daftar untuk melihat detailnya.</EmptyState>}
      </div>
    </div>
  );
}

function Detail({ a, onDone }: { a: Anomaly; onDone: () => void }) {
  const { pkgById, locById, snapshot, now, ensureAnomalySummary, anomalyAction, logAccess } = useAppData();
  const [trail, setTrail] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [summaryState, setSummaryState] = useState<"siap" | "memuat">(a.ai_summary ? "siap" : "memuat");

  useEffect(() => {
    if (a.ai_summary) return;
    setSummaryState("memuat");
    ensureAnomalySummary(a).finally(() => setSummaryState("siap"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id]);

  // Peta detail menampilkan titik rumah persis: pembukaannya dicatat di log akses.
  useEffect(() => {
    if (a.center && a.affected_package_ids.some((id) => locById.has(id))) logAccess("LIHAT_LOKASI_PENERIMA", `Peta kejanggalan ${a.id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id]);

  const pkgs = a.affected_package_ids.map((id) => pkgById.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof pkgById.get>>[];
  const related = snapshot.disputes.filter((d) => a.affected_package_ids.includes(d.package_id));
  const actors = new Set(pkgs.map((p) => p.current_holder_name));

  const act = async (action: AnomalyAction["action"]) => {
    setBusy(action);
    await anomalyAction(a, action, note.trim() || null);
    setBusy(null);
    setNote("");
    setMsg(`Tindak lanjut tercatat: ${ACTION_LABEL[action]}.`);
    if (action === "SELESAI") onDone();
  };

  return (
    <section aria-labelledby="detail-anomali" className="flex min-w-0 flex-col gap-5">
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
          <span className="text-label-sm text-muted">
            {ANOMALY_TYPE_LABEL[a.type]} · Kel. {a.kelurahan}
          </span>
          {pkgs.some((p) => isDelayed(p, now)) && (
            <Link href="/dinsos/terlambat" className="inline-flex min-h-8 items-center gap-1 rounded-full bg-warning-soft px-3 text-label-sm text-on-warning-soft hover:underline">
              <Icon name="schedule" size={14} /> Ada paket terlambat
            </Link>
          )}
          {related.length > 0 && (
            <Link href={`/dinsos/sanggah?id=${encodeURIComponent(related[0].id)}`} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-danger-soft px-3 text-label-sm text-on-danger-soft hover:underline">
              <Icon name="report" size={14} /> {related.length} sanggah warga
            </Link>
          )}
        </div>
        <h2 id="detail-anomali" className="mt-2 text-headline-md text-navy">
          {a.rule_summary}
        </h2>

        <div className="mt-4 rounded-lg bg-primary-soft p-4 text-on-primary-soft">
          <p className="flex items-center gap-2 text-label-lg">
            <Icon name="policy" size={18} /> {a.ai_source === "gemini" ? "Analisis Gemini" : "Ringkasan otomatis"}
          </p>
          <p className="mt-1 text-body-lg" aria-live="polite">
            {summaryState === "memuat" && !a.ai_summary ? "Menyusun ringkasan…" : a.ai_summary ?? a.rule_summary}
          </p>
          {a.ai_source === "aturan" && <p className="mt-1 text-label-sm">Disusun dari aturan karena Gemini belum dikonfigurasi atau tidak terjangkau.</p>}
          <Button variant="ghost" icon="refresh" className="mt-2 -ml-4" disabled={summaryState === "memuat"} onClick={() => { setSummaryState("memuat"); ensureAnomalySummary(a, true).finally(() => setSummaryState("siap")); }}>
            {summaryState === "memuat" ? "Menyusun…" : "Susun ulang ringkasan"}
          </Button>
        </div>

        <dl className="mt-4 grid gap-3 text-body-md sm:grid-cols-3">
          <div>
            <dt className="text-label-sm text-muted">Paket terdampak</dt>
            <dd className="text-title-md">{a.affected_package_ids.length}</dd>
          </div>
          <div>
            <dt className="text-label-sm text-muted">Akun petugas terlibat</dt>
            <dd className="text-title-md">{actors.size}</dd>
          </div>
          {a.center && (
            <div>
              <dt className="text-label-sm text-muted">Titik</dt>
              <dd className="font-mono text-mono-md">{formatKoordinat(a.center.lat, a.center.lng)}</dd>
            </div>
          )}
        </dl>
      </div>

      {a.center && (
        <MapView
          label={`Peta titik kejanggalan di Kel. ${a.kelurahan}`}
          center={a.center}
          zoom={16}
          className="h-[260px]"
          points={pkgs.flatMap((p) => {
            const h = locById.get(p.id);
            return h ? [{ id: p.id, lat: h.lat, lng: h.lng, tone: "normal" as const, label: `Rumah ${p.recipient_masked_name}` }] : [];
          })}
          clusters={a.type === "GPS_CLUSTER" ? [{ id: a.id, lat: a.center.lat, lng: a.center.lng, count: a.affected_package_ids.length, label: "Titik bukti terima" }] : []}
        />
      )}
      {a.type === "GPS_CLUSTER" && <p className="-mt-3 text-body-md text-muted">Titik hijau: rumah penerima. Lingkaran merah: titik GPS tempat semua bukti terima dicatat. Pembukaan peta ini tercatat di log akses.</p>}

      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[600px] text-left text-body-md">
          <caption className="px-4 pt-3 text-left text-title-md">Paket terdampak</caption>
          <thead className="border-b border-border text-label-sm text-muted">
            <tr>
              <th scope="col" className="px-4 py-2">Kode</th>
              <th scope="col" className="px-4 py-2">Penerima</th>
              <th scope="col" className="px-4 py-2">Waktu diterima</th>
              <th scope="col" className="px-4 py-2">Pemeriksaan foto</th>
              <th scope="col" className="px-4 py-2"><span className="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pkgs.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2"><PackageCode code={p.id} size="sm" /></td>
                <td className="px-4 py-2">{p.recipient_masked_name}</td>
                <td className="px-4 py-2 font-mono text-mono-sm">{p.delivery_proof ? formatWita(p.delivery_proof.timestamp) : "-"}</td>
                <td className="px-4 py-2">
                  {p.delivery_proof?.ai_check_status === "MERAGUKAN" ? <Badge tone="danger" icon="warning">Meragukan</Badge> : p.delivery_proof?.ai_check_status === "VALID" ? <Badge tone="success">Jelas</Badge> : <Badge tone="neutral">Belum</Badge>}
                </td>
                <td className="px-4 py-2 text-right">
                  <Button variant="ghost" onClick={() => setTrail(p.id)} aria-label={`Lihat jejak ${p.id}`}>
                    Jejak
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {related.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-4">
          <h3 className="text-title-md">Sanggah warga terkait ({related.length})</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {related.map((d) => (
              <li key={d.id}>
                <Link href={`/dinsos/sanggah?id=${d.id}`} className="flex min-h-12 flex-wrap items-center gap-2 rounded-md p-2 hover:bg-primary-soft">
                  <span className="font-mono text-mono-md">{d.id}</span>
                  <span className="text-body-md">{d.description.slice(0, 90)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {a.status !== "RESOLVED" && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          <h3 className="text-title-md">Tindak lanjut</h3>
          <Field label="Catatan (opsional)" hint="Disimpan bersama riwayat tindak lanjut.">
            {(p) => <TextArea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} placeholder="Tulis catatan tindak lanjut di sini" />}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="refresh" disabled={busy !== null} onClick={() => act("VERIFIKASI_ULANG")}>{ACTION_LABEL.VERIFIKASI_ULANG}</Button>
            <Button variant="secondary" icon="flag" disabled={busy !== null} onClick={() => act("ESKALASI")}>{ACTION_LABEL.ESKALASI}</Button>
            <Button icon="task_alt" disabled={busy !== null} onClick={() => act("SELESAI")}>{ACTION_LABEL.SELESAI}</Button>
          </div>
          <p role="status" className="text-body-md text-on-success-soft">{msg}</p>
        </div>
      )}

      {a.history.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-4">
          <h3 className="text-title-md">Riwayat tindak lanjut</h3>
          <ol className="mt-2 flex flex-col gap-2">
            {a.history.map((h, i) => (
              <li key={i} className="text-body-md">
                <span className="font-semibold">{ACTION_LABEL[h.action]}</span> · {h.by_name} · {formatWaktuLengkap(h.at)}
                {h.note && <p className="text-muted">{h.note}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}

      <PackageTrailDialog packageId={trail} onClose={() => setTrail(null)} />
    </section>
  );
}
