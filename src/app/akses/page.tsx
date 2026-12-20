"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { SimBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { useApp } from "@/lib/app-context";
import { MODE_LABEL } from "@/lib/mode";
import { formatWaktuLengkap } from "@/lib/domain/format";

const ENTRIES: { href: string; icon: IconName; title: string; who: string; desc: string }[] = [
  { href: "/petugas", icon: "qr_code_scanner", title: "Aplikasi Petugas", who: "Gudang, kelurahan, Agen Perlinsos", desc: "Scan QR serah terima, daftar antar prioritas lansia & disabilitas, bukti terima di rumah warga." },
  { href: "/dinsos", icon: "dashboard", title: "Dashboard Dinsos", who: "Admin Dinas Sosial", desc: "Realisasi per kelurahan, peta titik serah terima, peringatan kejanggalan, sanggah warga, laporan otomatis." },
  { href: "/warga", icon: "search", title: "Cek Status Warga", who: "Warga penerima (simulasi kanal Lontara+)", desc: "Lihat posisi paket tanpa membuka NIK, tanya asisten, ajukan sanggah." },
];

export default function AksesPage() {
  const { mode, setMode, serverAvailable, status, source, resetDemo } = useApp();
  const [generatedAt, setGeneratedAt] = useState<number | null>(null);
  const [resetting, setResetting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "demo" || !source) return;
    source.start(null).then(() => setGeneratedAt(source.meta?.()?.generated_at ?? null));
  }, [mode, source]);

  return (
    <div className="min-h-dvh bg-background">
      <header className="on-navy bg-navy text-on-navy">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="rounded-md" aria-label="Kembali ke beranda SAMPAI">
            <Logo sub="Kota Makassar" />
          </Link>
          <div className="flex items-center gap-2">
            <SimBadge className="!border-white/40 !text-on-navy-muted" />
            <Link
              href="/"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-white/25 px-3 text-label-sm text-on-navy hover:bg-navy-muted"
            >
              <Icon name="arrow_back" size={16} />
              <span className="hidden sm:inline">Beranda</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="konten" className="mx-auto grid max-w-5xl gap-10 px-4 py-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14 lg:py-16">
        <section aria-labelledby="judul" className="flex flex-col gap-5">
          <h1 id="judul" className="text-display-sm text-navy lg:text-display-lg">
            Akses cepat aplikasi SAMPAI.
          </h1>
          <p className="text-body-lg text-on-surface">
            Pilih sumber data lalu masuk ke peran yang ingin diuji: Petugas lapangan, Admin Dinas Sosial, atau halaman Cek Status Warga.
          </p>

          <div className="rounded-lg border border-border bg-surface p-4">
            <h2 className="text-title-md">Sumber data</h2>
            {mode === null ? (
              <p className="mt-1 text-body-md text-muted">Memeriksa konfigurasi…</p>
            ) : (
              <>
                <p className="mt-1 text-body-md text-muted">
                  Sedang memakai <strong className="text-on-surface">{MODE_LABEL[mode]}</strong>.{" "}
                  {mode === "demo"
                    ? "2.000 paket simulasi tersimpan di peramban ini. Buka dashboard di tab lain untuk melihat perubahan langsung."
                    : "Data dibaca dari database MySQL lewat server aplikasi. Login petugas memakai akun di database."}
                </p>
                {mode === "demo" && generatedAt && (
                  <p className="mt-1 text-body-md text-muted">Data demo dibuat {formatWaktuLengkap(generatedAt)}.</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {serverAvailable && (
                    <div role="radiogroup" aria-label="Pilih sumber data" className="flex gap-2">
                      {(["server", "demo"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={mode === m}
                          onClick={() => setMode(m)}
                          className={`min-h-12 rounded-md border px-4 text-label-lg ${mode === m ? "border-navy bg-navy text-on-navy" : "border-border-strong bg-surface text-on-surface hover:bg-primary-soft"}`}
                        >
                          {MODE_LABEL[m]}
                        </button>
                      ))}
                    </div>
                  )}
                  {mode === "demo" && (
                    <Button
                      variant="secondary"
                      icon="refresh"
                      disabled={resetting}
                      onClick={async () => {
                        setResetting(true);
                        await resetDemo();
                        setGeneratedAt(source?.meta?.()?.generated_at ?? null);
                        setResetting(false);
                        setMsg("Data demo dibuat ulang. Semua perubahan sebelumnya dihapus dari peramban ini.");
                      }}
                    >
                      {resetting ? "Membuat ulang…" : "Atur ulang data demo"}
                    </Button>
                  )}
                </div>
                {status && !serverAvailable && (
                  <p className="mt-2 text-body-md text-muted">
                    Server MySQL belum siap ({status.mysql_reason ?? "tidak terhubung"}), jadi Mode Demo lokal dipakai. Lihat README bagian MySQL.
                  </p>
                )}
                {status && (
                  <p className="mt-1 text-body-md text-muted">
                    Analisis AI: {status.gemini ? "Gemini aktif" : "Gemini belum dikonfigurasi, memakai aturan cadangan"}.
                  </p>
                )}
                <p role="status" className="mt-2 text-body-md text-on-success-soft">
                  {msg}
                </p>
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="masuk" className="flex flex-col gap-6">
          <h2 id="masuk" className="sr-only">
            Pilih antarmuka
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {ENTRIES.map((e) => (
              <li key={e.href}>
                <Link href={e.href} className="group flex items-start gap-4 p-5 hover:bg-primary-soft focus-visible:bg-primary-soft">
                  <span className="mt-0.5 flex h-11 w-11 items-center justify-center rounded-md bg-navy text-on-navy">
                    <Icon name={e.icon} size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-headline-md text-navy group-hover:underline">{e.title}</span>
                    <span className="block text-label-sm text-muted">{e.who}</span>
                    <span className="mt-1 block text-body-md text-on-surface">{e.desc}</span>
                  </span>
                  <Icon name="chevron_right" size={24} className="mt-2 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-body-md text-muted">
          <p>Prototipe Makassar Hackathon 2026 · Tim Rahasia Negara. Bukan layanan resmi pemerintah.</p>
          <Link href="/warga/privasi" className="inline-flex min-h-12 items-center text-primary underline-offset-4 hover:underline">
            Kebijakan privasi
          </Link>
        </div>
      </footer>
    </div>
  );
}
