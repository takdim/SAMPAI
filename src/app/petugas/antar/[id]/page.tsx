"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useAppData } from "@/lib/app-context";
import { canDeliver, canReschedule } from "@/lib/domain/status";
import { formatTanggal, formatWita } from "@/lib/domain/format";
import { useLocation } from "@/lib/use-location";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Badge, PackageCode, PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { LocationRow } from "@/components/LocationRow";
import { checkDeliveryDistance, formatJarak } from "@/lib/domain/location";
import { buildRecipientContact } from "@/lib/domain/contact";
import { PhotoCapture, type CapturedPhoto } from "@/components/PhotoCapture";
import { HomeHint } from "@/components/HomeHint";

type Face = { state: "belum" } | { state: "memeriksa" } | { state: "cocok"; score: number } | { state: "tidak"; score: number };

export default function BuktiTerimaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const app = useAppData();
  const { user, pkgById, locById, deliveryRadiusM, anomalies, load, deliver, mode, status } = app;
  const pkg = pkgById.get(decodeURIComponent(id));
  const home = pkg ? locById.get(pkg.id) : undefined;
  const openAnom = pkg ? anomalies.find((a) => a.status !== "RESOLVED" && a.affected_package_ids.includes(pkg.id)) : undefined;
  const lastFollowUp = openAnom?.history.slice().reverse().find((h) => h.action === "VERIFIKASI_ULANG" || h.action === "ESKALASI");
  const isReverify = Boolean(pkg && pkg.status === "DITERIMA_WARGA" && pkg.has_anomaly);
  const [face, setFace] = useState<Face>({ state: "belum" });
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ queued: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Lokasi simulasi hanya untuk mode demo; di luar itu bukti terima wajib memakai GPS perangkat.
  const allowSimulation = mode !== "server" || Boolean(status?.quick_login);
  const loc = useLocation(home ?? null, !allowSimulation);
  const near = loc.state === "siap" && loc.point ? checkDeliveryDistance(home, loc.point, deliveryRadiusM) : null;

  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  if (load !== "ready") return <LoadingState what="data paket" />;
  if (!pkg || !user) {
    return <EmptyState icon="search" title="Paket tidak ditemukan" action={<ButtonLink href="/petugas" variant="secondary">Kembali ke daftar antar</ButtonLink>}>Kode {decodeURIComponent(id)} tidak ada di data penyaluran.</EmptyState>;
  }

  const allowed = canDeliver(pkg, user);
  const reschedulable = canReschedule(pkg, user);

  const runFace = (match: boolean) => {
    setFace({ state: "memeriksa" });
    // Simulasi layanan biometrik Dukcapil (SPLP). Tidak ada gambar wajah yang diambil atau disimpan.
    setTimeout(() => {
      const score = match ? +(0.9 + Math.random() * 0.09).toFixed(2) : +(0.31 + Math.random() * 0.2).toFixed(2);
      setFace(match ? { state: "cocok", score } : { state: "tidak", score });
    }, 1200);
  };

  const missing = [
    face.state !== "cocok" && "verifikasi wajah cocok",
    !photo && "foto serah terima",
    loc.state !== "siap" && "lokasi GPS",
    near && !near.ok && `posisi dalam ${deliveryRadiusM} m dari rumah penerima`,
  ].filter(Boolean) as string[];

  const submit = async () => {
    if (missing.length || !photo || !loc.point || face.state !== "cocok") return;
    setBusy(true);
    setError(null);
    const r = await deliver(pkg.id, { point: loc.point, face_verified: true, face_score: face.score }, photo.dataUrl, photo.stats);
    setBusy(false);
    if (r.ok) setDone({ queued: Boolean(r.queued) });
    else setError(r.reason);
  };

  const proof = pkg.delivery_proof;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <Link href="/petugas" className="inline-flex h-12 w-12 items-center justify-center rounded-md hover:bg-primary-soft" aria-label="Kembali ke daftar antar">
          <Icon name="arrow_back" size={24} />
        </Link>
        <h1 className="text-headline-lg">Bukti terima</h1>
      </div>

      <section aria-label="Data paket" className="rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <PackageCode code={pkg.id} size="lg" />
          <StatusBadge status={pkg.status} />
          {pkg.priority_reason && <PriorityBadge reason={pkg.priority_reason} />}
        </div>
        <p className="mt-2 text-headline-md">{pkg.recipient_masked_name.replace(/\(RT (\d+)\)/, `(${pkg.rt_rw})`)}</p>
        <p className="text-body-md text-muted">
          Kel. {pkg.kelurahan} · {pkg.item_type}
        </p>
        {home && <HomeHint home={home} />}
        {(() => {
          const contact = buildRecipientContact(pkg, user.name);
          return (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={contact.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-md border border-success bg-success-soft px-3 text-label-lg text-on-success-soft hover:opacity-90"
                aria-label={`Kirim pesan WhatsApp ke penerima ${pkg.recipient_masked_name} (${contact.displayPhone}, kontak simulasi)`}
              >
                <Icon name="chat" size={18} /> WhatsApp ({contact.displayPhone})
              </a>
              <a
                href={contact.smsUrl}
                className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-label-lg hover:bg-primary-soft"
                aria-label={`Kirim SMS ke penerima ${pkg.recipient_masked_name} (${contact.displayPhone}, kontak simulasi)`}
              >
                <Icon name="send" size={18} /> SMS
              </a>
              <span className="text-label-sm text-muted">kontak simulasi</span>
            </div>
          );
        })()}
        <p className="mt-2 flex items-center gap-2 text-body-md text-muted">
          <Icon name="lock" size={16} /> Nama disamarkan sesuai UU PDP. NIK tidak ditampilkan.
        </p>
      </section>

      {done ? (
        <section aria-live="polite" className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
          <div className={`flex gap-3 rounded-md p-3 ${done.queued ? "bg-warning-soft text-on-warning-soft" : "bg-success-soft text-on-success-soft"}`}>
            <Icon name={done.queued ? "cloud_off" : "check_circle"} size={24} />
            <p className="text-body-lg">
              {done.queued
                ? "Bukti terima disimpan di perangkat (Menunggu sinkron) dan dikirim otomatis saat sinyal kembali."
                : `Bukti terima ${pkg.id} terkirim, ${formatWita(proof?.timestamp ?? Date.now())}.`}
            </p>
          </div>
          {!done.queued && proof && (
            <p className="flex items-center gap-2 text-body-md">
              <Icon name="policy" size={18} />
              Pemeriksaan foto:{" "}
              {proof.ai_check_status === "MENUNGGU" ? (
                <span className="text-muted">sedang diperiksa…</span>
              ) : proof.ai_check_status === "VALID" ? (
                <Badge tone="success" icon="check_circle">Foto jelas</Badge>
              ) : (
                <Badge tone="danger" icon="warning">Meragukan: {proof.ai_note}</Badge>
              )}
              {proof.ai_source && <span className="text-label-sm text-muted">({proof.ai_source === "gemini" ? "Gemini" : "pemeriksaan dasar"})</span>}
            </p>
          )}
          <ButtonLink href="/petugas" icon="list_alt" block size="lg">
            Kembali ke daftar antar
          </ButtonLink>
        </section>
      ) : !allowed.ok ? (
        <ErrorState title="Bukti terima tidak bisa dicatat" action={<ButtonLink href="/petugas" variant="secondary">Kembali</ButtonLink>}>
          {allowed.reason}
        </ErrorState>
      ) : (
        <>
          {isReverify && (
            <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger bg-danger-soft p-4 text-on-danger-soft">
              <Icon name="warning" size={24} className="mt-0.5 shrink-0" />
              <div className="flex flex-col gap-1">
                <p className="text-label-lg">
                  {openAnom?.status === "ESCALATED"
                    ? "Paket ini dieskalasi ke audit lapangan oleh Dinsos"
                    : openAnom?.status === "INVESTIGATING"
                      ? "Dinas Sosial meminta verifikasi ulang bukti terima"
                      : "Foto bukti terima sebelumnya ditandai meragukan"}
                </p>
                {lastFollowUp?.note && <p className="text-body-md">Catatan Dinsos: {lastFollowUp.note}</p>}
                {pkg.delivery_proof?.ai_note && <p className="text-body-md">Pemeriksaan foto: {pkg.delivery_proof.ai_note}</p>}
                <p className="text-body-md">Pastikan foto baru menampilkan paket bansos secara jelas bersama penerima atau di depan rumah.</p>
              </div>
            </div>
          )}
          <section aria-labelledby="langkah" className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-4">
            <h2 id="langkah" className="sr-only">Langkah bukti terima</h2>

            <div className="flex flex-col gap-2">
              <div className="flex items-start gap-3">
                <Icon name="face" size={22} className="mt-0.5 text-primary" />
                <div className="min-w-0 flex-1" aria-live="polite">
                  <p className="text-label-lg">Verifikasi wajah</p>
                  {face.state === "belum" && <p className="text-body-md text-muted">Simulasi layanan Dukcapil. Gambar wajah tidak disimpan, hanya hasil cocok atau tidak.</p>}
                  {face.state === "memeriksa" && <p className="text-body-md text-muted">Mencocokkan dengan data Dukcapil (simulasi)…</p>}
                  {face.state === "cocok" && (
                    <p className="text-body-md text-on-success-soft">
                      Cocok · skor {Math.round(face.score * 100)}% (simulasi Dukcapil)
                    </p>
                  )}
                  {face.state === "tidak" && (
                    <p className="text-body-md text-danger-strong">
                      Tidak cocok · skor {Math.round(face.score * 100)}%. Paket tidak boleh diserahkan. Ulangi atau jadwalkan ulang.
                    </p>
                  )}
                </div>
                {face.state === "cocok" && <Badge tone="success" icon="check_circle">Terverifikasi</Badge>}
              </div>
              {face.state !== "cocok" && (
                <div className="flex flex-wrap gap-2 pl-9">
                  <Button onClick={() => runFace(true)} disabled={face.state === "memeriksa"} icon="face">
                    {face.state === "tidak" ? "Ulangi verifikasi" : "Mulai verifikasi wajah"}
                  </Button>
                  <Button variant="ghost" onClick={() => runFace(false)} disabled={face.state === "memeriksa"}>
                    Coba skenario tidak cocok
                  </Button>
                </div>
              )}
            </div>

            <PhotoCapture label="Foto serah terima" hint="Paket terlihat jelas di tangan penerima atau di depan rumah." value={photo} onChange={setPhoto} />

            <LocationRow loc={loc} allowSimulation={allowSimulation} />
            {near && near.meter !== null && (
              <p
                role={near.ok ? "status" : "alert"}
                className={`flex items-start gap-2 rounded-md p-3 text-body-md ${near.ok ? "bg-success-soft text-on-success-soft" : "bg-danger-soft text-on-danger-soft"}`}
              >
                <Icon name={near.ok ? "check_circle" : "block"} size={20} className="mt-0.5 shrink-0" />
                {near.ok ? `Anda berada ± ${formatJarak(near.meter)} dari rumah penerima.` : near.reason}
              </p>
            )}

            <div className="flex items-start gap-3">
              <Icon name="schedule" size={22} className="mt-0.5 text-primary" />
              <div>
                <p className="text-label-lg">Waktu tercatat</p>
                <p className="font-mono text-mono-md">
                  {formatWita(clock)} · {formatTanggal(clock)}
                </p>
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-2">
            {error && <ErrorState title="Bukti terima gagal dikirim">{error}</ErrorState>}
            <Button size="lg" block icon="send" onClick={submit} disabled={busy || missing.length > 0}>
              {busy ? "Mengirim…" : allowed.plan.action}
            </Button>
            {missing.length > 0 && <p className="text-body-md text-muted">Belum lengkap: {missing.join(", ")}.</p>}
          </div>

          <div className="rounded-lg border border-border bg-surface p-4">
            <p className="text-label-lg">Penerima tidak di rumah?</p>
            {reschedulable.ok ? (
              <ButtonLink href={`/petugas/antar/${pkg.id}/jadwal-ulang`} variant="secondary" icon="event_repeat" block className="mt-2">
                Jadwalkan ulang
              </ButtonLink>
            ) : (
              <p className="mt-1 text-body-md text-on-warning-soft">{reschedulable.reason}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
