"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/lib/app-context";
import { normalizePackageCode } from "@/lib/domain/codes";
import { DISPUTE_CATEGORY_LABEL } from "@/lib/domain/mutations";
import type { DisputeCategory } from "@/lib/domain/types";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/States";
import { PhotoCapture, type CapturedPhoto } from "@/components/PhotoCapture";
import { SpeakButton } from "@/components/SpeakButton";

export default function SanggahWargaPage() {
  return (
    <Suspense fallback={<LoadingState what="formulir" />}>
      <Form />
    </Suspense>
  );
}

const CITIZEN_CATEGORIES: DisputeCategory[] = ["BELUM_DITERIMA", "TIDAK_UTUH", "PINDAH_DOMISILI"];

const HINT: Record<DisputeCategory, string> = {
  BELUM_DITERIMA: "Status di aplikasi tertulis diterima, padahal paket belum sampai ke tangan Anda.",
  TIDAK_UTUH: "Paket diterima tetapi isi paket kurang, rusak, atau tidak sesuai.",
  PINDAH_DOMISILI: "Diteruskan ke Admin Dinsos untuk penyesuaian alamat pengantaran.",
  LAINNYA: "Kendala lain terkait penyaluran, misalnya diminta pungutan.",
};

function Form() {
  const { createDispute } = useApp();
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("kode") ?? "");
  const [category, setCategory] = useState<DisputeCategory | null>(null);
  const [desc, setDesc] = useState("");
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);

  if (ticket) {
    return (
      <section
        aria-labelledby="terkirim"
        className="mobile-subtle-shadow flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-5"
        aria-live="polite"
      >
        <div className="flex items-start gap-3 rounded-[14px] bg-success-soft p-3.5 text-on-success-soft">
          <Icon name="check_circle" size={26} className="shrink-0" />
          <div>
            <h1 id="terkirim" className="font-display text-title-md font-extrabold">
              Sanggah penyaluran berhasil dikirim
            </h1>
            <p className="mt-0.5 text-body-md">
              Laporan masuk ke Dinas Sosial. Simpan nomor tiket berikut untuk memantau tanggapan.
            </p>
          </div>
        </div>
        <p className="py-2 text-center font-mono text-[1.75rem] font-extrabold leading-tight text-navy">
          {ticket}
        </p>
        <SpeakButton
          text={`Nomor tiket sanggah Anda: ${ticket.split("").join(" ")}`}
          label="Bacakan nomor tiket"
          className="w-full justify-center !rounded-[14px] !border-border !bg-[#EDF3FF] font-bold !text-primary hover:!bg-primary-soft"
        />
        <ButtonLink href={`/warga?kode=${ticket}`} icon="search" size="lg" className="!rounded-[14px]">
          Pantau status sanggah
        </ButtonLink>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="daftar-perlinsos"
        className="flex flex-col gap-3 rounded-[20px] border border-border bg-primary-soft p-5 text-on-primary-soft"
      >
        <div className="flex items-start gap-2.5">
          <Icon name="info" size={22} className="mt-0.5 shrink-0 text-primary" />
          <div className="flex flex-col gap-1.5">
            <h2 id="daftar-perlinsos" className="font-display text-[1rem] font-extrabold text-navy">
              Pendaftaran &amp; sanggah kelayakan
            </h2>
            <p className="text-body-md text-on-surface">
              Ingin mendaftar atau mengusulkan warga yang belum menerima bansos? Pendaftaran dan sanggah kelayakan dilakukan di Perlinsos.
            </p>
            <p className="text-label-sm font-normal text-muted">
              Tidak bisa mendaftar sendiri? Minta bantuan Agen Perlinsos di RT/RW Anda.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href="https://perlinsos.kemensos.go.id/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Buka Perlinsos (membuka situs resmi pemerintah di tab baru)"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-navy px-4 text-label-lg font-bold text-on-navy hover:opacity-90"
          >
            <Icon name="travel_explore" size={18} />
            <span>Buka Perlinsos</span>
          </a>
          <SpeakButton
            text="Ingin mendaftar atau mengusulkan warga yang belum menerima bansos? Pendaftaran dan sanggah kelayakan dilakukan di Perlinsos. Tidak bisa mendaftar sendiri? Minta bantuan Agen Perlinsos di RT atau RW Anda. Untuk kendala paket seperti paket belum sampai, isi paket tidak sesuai, atau penerima sudah pindah domisili, silakan laporkan lewat formulir sanggah di bawah ini."
            label="Bacakan panduan"
            className="flex-1 justify-center !rounded-[14px] !border-border !bg-[#EDF3FF] font-bold !text-primary hover:!bg-surface"
          />
        </div>
      </section>

      <form
        noValidate
        className="mobile-subtle-shadow flex flex-col gap-4 rounded-[20px] border border-border bg-surface p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const err: Record<string, string> = {};
          const c = normalizePackageCode(code);
          if (!c) err.code = "Isi kode paket, contoh PKT-7F3K-21.";
          if (!category) err.category = "Pilih jenis kendala.";
          if (desc.trim().length < 10) err.desc = "Ceritakan singkat, minimal 10 karakter.";
          if (!agree) err.agree = "Centang persetujuan agar laporan bisa diproses.";
          setErrors(err);
          if (Object.keys(err).length) return;
          setBusy(true);
          setFailure(null);
          const r = await createDispute({
            package_id: c!,
            category: category!,
            description: desc,
            photo_data_url: photo?.dataUrl ?? null,
          });
          setBusy(false);
          if (r.ok) setTicket(r.ticket);
          else setFailure(r.reason);
        }}
      >
        <div>
          <h1 className="font-display text-[1.125rem] font-extrabold text-navy">Ajukan sanggah penyaluran</h1>
          <p className="mt-0.5 text-body-md text-muted">
            Laporkan bila paket belum sampai, isi paket tidak sesuai, atau penerima sudah pindah domisili.
          </p>
        </div>

        <Field label="Kode paket" error={errors.code}>
          {(p) => (
            <TextInput
              {...p}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="PKT-XXXX-XX"
              className="!rounded-[14px] font-mono uppercase"
              autoComplete="off"
            />
          )}
        </Field>

        <fieldset aria-describedby={errors.category ? "err-kategori" : undefined} className="flex flex-col gap-2">
          <legend className="text-label-lg font-extrabold text-navy">Jenis kendala</legend>
          {CITIZEN_CATEGORIES.map((c) => {
            const active = category === c;
            return (
              <label
                key={c}
                className={`flex min-h-14 items-start gap-3 rounded-[14px] border p-3 transition-colors duration-100 ${
                  active ? "border-primary bg-[#EDF3FF]" : "border-border-strong bg-surface hover:bg-[#F8FAFF]"
                }`}
              >
                <input
                  type="radio"
                  name="kategori"
                  checked={active}
                  onChange={() => setCategory(c)}
                  className="mt-1 h-5 w-5 accent-[#1e5bef]"
                />
                <span>
                  <span className="block text-label-lg font-bold text-navy">{DISPUTE_CATEGORY_LABEL[c]}</span>
                  <span className="block text-body-md text-muted">{HINT[c]}</span>
                </span>
              </label>
            );
          })}
          {errors.category && <p id="err-kategori" className="text-body-md text-danger-strong">{errors.category}</p>}
        </fieldset>

        <Field label="Ceritakan singkat" hint="Tanpa menulis NIK atau nomor HP." error={errors.desc}>
          {(p) => (
            <TextArea
              {...p}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              maxLength={600}
              placeholder="Tulis kendala Anda di sini"
              className="!rounded-[14px]"
            />
          )}
        </Field>

        <PhotoCapture
          label="Foto pendukung (opsional)"
          hint="Misalnya foto isi paket yang tidak utuh."
          value={photo}
          onChange={setPhoto}
        />

        <div className="flex flex-col gap-1">
          <label className="flex min-h-12 items-start gap-3">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#1e5bef]"
              aria-describedby={errors.agree ? "err-setuju" : undefined}
            />
            <span className="text-body-md">
              Saya setuju laporan ini diproses Dinas Sosial untuk menindaklanjuti sanggah. Baca{" "}
              <Link href="/warga/privasi" className="text-primary underline underline-offset-4">kebijakan privasi</Link>.
            </span>
          </label>
          {errors.agree && <p id="err-setuju" className="text-body-md text-danger-strong">{errors.agree}</p>}
        </div>

        {failure && (
          <p role="alert" className="rounded-[12px] bg-danger-soft px-3 py-2 text-body-md font-semibold text-on-danger-soft">
            {failure}
          </p>
        )}

        <Button type="submit" size="lg" icon="send" disabled={busy} className="!rounded-[14px]">
          {busy ? "Mengirim…" : "Kirim laporan sanggah"}
        </Button>
        <p className="flex items-start gap-2 text-body-md text-muted">
          <Icon name="info" size={18} className="mt-0.5 shrink-0" /> Kami tidak meminta nomor HP. Pantau tindak lanjut dengan nomor tiket di halaman cek status.
        </p>
      </form>
    </div>
  );
}
