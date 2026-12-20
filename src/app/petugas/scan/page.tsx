"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAppData } from "@/lib/app-context";
import { normalizePackageCode } from "@/lib/domain/codes";
import { planHandover, STATUS_LABEL } from "@/lib/domain/status";
import { formatWita } from "@/lib/domain/format";
import { GUDANG, kelurahanByName } from "@/lib/seed/kelurahan";
import { useLocation } from "@/lib/use-location";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { PackageCode, PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { LocationRow } from "@/components/LocationRow";
import { QrScanPanel } from "@/components/QrScanPanel";
import { ErrorState, LoadingState } from "@/components/ui/States";

export default function ScanPage() {
  return (
    <Suspense fallback={<LoadingState what="pemindai" />}>
      <Scan />
    </Suspense>
  );
}

type Result = { kind: "ok"; text: string; queued: boolean } | { kind: "error"; text: string } | null;

function Scan() {
  const app = useAppData();
  const { user, pkgById, load, handover, mode, status } = app;
  const params = useSearchParams();
  const [code, setCode] = useState<string | null>(() => normalizePackageCode(params.get("kode") ?? ""));
  const [manual, setManual] = useState(params.get("kode") ?? "");
  const [manualError, setManualError] = useState<string | null>(null);
  const [result, setResult] = useState<Result>(null);
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(() => Date.now());

  const pkg = code ? pkgById.get(code) : undefined;
  const plan = pkg && user ? planHandover(pkg, user) : null;

  const simTarget = useMemo(() => {
    if (!user) return null;
    if (user.role === "petugas_gudang") return GUDANG.point;
    const k = kelurahanByName(pkg?.kelurahan ?? user.kelurahan ?? "");
    return k?.office ?? null;
  }, [user, pkg]);
  const loc = useLocation(simTarget, mode === "server" && !status?.quick_login);

  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const confirm = async () => {
    if (!pkg || !plan?.ok) return;
    setBusy(true);
    const r = await handover(pkg.id, loc.point);
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (r.ok) {
      setResult({
        kind: "ok",
        queued: Boolean(r.queued),
        text: r.queued
          ? `Serah terima ${pkg.id} disimpan di perangkat dan akan dikirim otomatis saat sinyal kembali.`
          : `Serah terima ${pkg.id} tercatat: ${plan.plan.route}, ${formatWita(Date.now())}.`,
      });
      setCode(null);
      setManual("");
    } else {
      setResult({ kind: "error", text: r.reason });
    }
  };

  if (load === "error") {
    return <ErrorState title="Data paket gagal dimuat">Muat ulang halaman setelah koneksi kembali.</ErrorState>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Link
          href="/petugas"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-navy hover:bg-[#EDF3FF]"
          aria-label="Kembali ke daftar tugas"
        >
          <Icon name="arrow_back" size={22} />
        </Link>
        <h1 className="font-display text-[1.375rem] font-extrabold text-navy">Scan QR paket</h1>
      </div>

      <div aria-live="polite">
        {result?.kind === "ok" && (
          <div
            role="status"
            className={`flex gap-3 rounded-[20px] p-4 ${
              result.queued ? "bg-warning-soft text-on-warning-soft" : "bg-success-soft text-on-success-soft"
            }`}
          >
            <Icon name={result.queued ? "cloud_off" : "check_circle"} size={24} className="shrink-0" />
            <p className="text-body-md font-semibold">{result.text}</p>
          </div>
        )}
        {result?.kind === "error" && <ErrorState title="Serah terima ditolak">{result.text}</ErrorState>}
      </div>

      {!pkg && (
        <section aria-labelledby="pemindai" className="flex flex-col gap-4">
          <h2 id="pemindai" className="sr-only">Pemindai kamera</h2>
          <div className="mobile-card-shadow overflow-hidden rounded-[24px] border border-border bg-surface p-2">
            <QrScanPanel
              fallback="Ketik kode paket di bawah."
              onCode={(c) => {
                setCode(c);
                setResult(null);
              }}
            />
          </div>

          <form
            className="mobile-card-shadow flex flex-col gap-3 rounded-[24px] border border-border bg-surface p-5"
            onSubmit={(e) => {
              e.preventDefault();
              const c = normalizePackageCode(manual);
              if (!c) {
                setManualError("Format kode: PKT-XXXX-XX, misalnya PKT-7F3K-21.");
                return;
              }
              if (load === "ready" && !pkgById.get(c)) {
                setManualError(`Kode ${c} tidak ditemukan di data penyaluran.`);
                return;
              }
              setManualError(null);
              setResult(null);
              setCode(c);
            }}
          >
            <Field label="Ketik kode paket" hint="Dipakai bila kamera bermasalah atau QR rusak." error={manualError}>
              {(p) => (
                <TextInput
                  {...p}
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                  placeholder="PKT-XXXX-XX"
                  autoCapitalize="characters"
                  autoComplete="off"
                  className="!rounded-[16px] !border-border !bg-[#F8FAFF] font-mono uppercase"
                />
              )}
            </Field>
            <Button
              type="submit"
              variant="secondary"
              icon="search"
              className="!rounded-[16px] !border-border !bg-[#EDF3FF] !text-primary hover:!bg-primary-soft"
            >
              Cari paket
            </Button>
          </form>
        </section>
      )}

      {code && load !== "ready" && <LoadingState what="data paket" />}

      {pkg && user && (
        <section
          aria-labelledby="konfirmasi"
          className="mobile-card-shadow flex flex-col gap-4 rounded-[28px] border border-border bg-surface p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-label-sm font-bold text-on-success-soft">
              <Icon name="check_circle" size={16} /> QR terbaca
            </span>
            <StatusBadge status={pkg.status} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h2 id="konfirmasi" className="rounded-full bg-[#EDF3FF] px-3.5 py-1.5">
              <PackageCode code={pkg.id} size="lg" />
            </h2>
            {pkg.priority_reason && <PriorityBadge reason={pkg.priority_reason} />}
          </div>

          {plan?.ok ? (
            <>
              <div className="flex items-center gap-3 rounded-[18px] bg-[#EDF3FF] p-3.5 text-on-primary-soft">
                <Icon name="swap_horiz" size={22} className="shrink-0 text-primary" />
                <p className="text-title-md font-extrabold text-navy">{plan.plan.route}</p>
              </div>
              <dl className="grid grid-cols-1 gap-3 rounded-[18px] bg-[#F8FAFF] p-4 text-body-md sm:grid-cols-2">
                <div>
                  <dt className="text-label-sm text-muted">Isi paket</dt>
                  <dd className="mt-0.5 font-semibold text-navy">{pkg.item_type}</dd>
                </div>
                <div>
                  <dt className="text-label-sm text-muted">Penerima</dt>
                  <dd className="mt-0.5 font-semibold text-navy">{pkg.recipient_masked_name}</dd>
                </div>
                {plan.plan.to === "KELUAR_GUDANG" ? (
                  <>
                    <div>
                      <dt className="text-label-sm text-muted">Diberangkatkan oleh</dt>
                      <dd className="mt-0.5 font-semibold text-navy">{user.name}</dd>
                    </div>
                    <div>
                      <dt className="text-label-sm text-muted">Tujuan</dt>
                      <dd className="mt-0.5 font-semibold text-navy">Kantor Kel. {pkg.kelurahan}</dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt className="text-label-sm text-muted">Diserahkan oleh</dt>
                      <dd className="mt-0.5 font-semibold text-navy">{pkg.current_holder_name ?? "Gudang"}</dd>
                    </div>
                    <div>
                      <dt className="text-label-sm text-muted">Diterima oleh</dt>
                      <dd className="mt-0.5 font-semibold text-navy">{user.name}</dd>
                    </div>
                  </>
                )}
                <div>
                  <dt className="text-label-sm text-muted">Waktu</dt>
                  <dd className="mt-0.5 font-mono text-mono-md text-navy">{formatWita(clock)}</dd>
                </div>
              </dl>
              <LocationRow loc={loc} />
              <Button size="lg" block icon="task_alt" onClick={confirm} disabled={busy || loc.state !== "siap"} className="!rounded-[16px]">
                {busy ? "Mencatat…" : "Konfirmasi serah terima"}
              </Button>
              {loc.state !== "siap" && (
                <p className="text-body-md text-muted">Tombol aktif setelah lokasi GPS tertangkap.</p>
              )}
            </>
          ) : (
            <ErrorState title="Paket tidak bisa diserahterimakan oleh peran Anda">
              {plan && !plan.ok ? plan.reason : ""} Status saat ini: {STATUS_LABEL[pkg.status]}.
            </ErrorState>
          )}
          <Button
            variant="ghost"
            icon="qr_code_scanner"
            className="!rounded-full"
            onClick={() => {
              setCode(null);
              setManual("");
              setResult(null);
            }}
          >
            Pindai paket lain
          </Button>
        </section>
      )}
    </div>
  );
}
