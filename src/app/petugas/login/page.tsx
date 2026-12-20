"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/lib/app-context";
import { SimBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { QUICK_ROLES } from "@/lib/seed/users";

const ROLE_ICON: Record<string, IconName> = {
  gudang_01: "warehouse",
  kel_mangasa: "apartment",
  agen_mangasa_01: "local_shipping",
  dinsos_01: "dashboard",
};

export default function LoginPage() {
  const { mode, user, sessionReady, loginPassword, quickLogin } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (sessionReady && user) router.replace(user.role === "admin_dinsos" ? "/dinsos" : "/petugas");
  }, [sessionReady, user, router]);

  const quick = async (uid: string) => {
    setBusy(uid);
    setError(null);
    const r = await quickLogin(uid);
    if (!r.ok) setError(r.reason);
    setBusy(null);
  };

  return (
    <div className="min-h-dvh bg-background pb-10">
      {/* Hero Navy melengkung, selaras mobile/LoginScreen */}
      <header className="on-navy mobile-hero rounded-b-[32px] pb-[68px] pt-5">
        <div className="relative z-10 mx-auto max-w-xl px-4">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <Link href="/" className="mobile-glass-pill text-[0.75rem] font-bold text-on-navy hover:bg-white/20">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-warning" />
              SAMPAI · Kota Makassar
            </Link>
            <SimBadge className="!border-white/30 !bg-white/10 !text-on-navy-muted" />
          </div>

          <div className="flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-[20px] bg-primary text-on-primary"
            >
              <Icon name="local_shipping" size={28} />
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-[1.625rem] font-extrabold leading-tight tracking-tight text-on-navy">
                SAMPAI Petugas
              </h1>
              <p className="mt-0.5 text-[0.8125rem] leading-snug text-on-navy-muted">
                Scan QR serah terima, rute antar, foto bukti terima, dan GPS real-time.
              </p>
            </div>
          </div>
        </div>
      </header>

      <main id="konten" className="relative z-10 mx-auto flex max-w-xl flex-col gap-4 px-4">
        <section
          aria-labelledby="judul-masuk"
          className="mobile-card-shadow -mt-11 flex flex-col gap-4 rounded-[28px] border border-border bg-surface p-5"
        >
          <h2 id="judul-masuk" className="font-display text-[1.25rem] font-extrabold text-navy">
            Masuk Akun Petugas
          </h2>

          {mode === "server" ? (
            <form
              className="flex flex-col gap-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                if (!email.trim() || !password) {
                  setError("Isi email petugas dan kata sandi.");
                  return;
                }
                setBusy("form");
                const r = await loginPassword(email, password);
                if (!r.ok) setError(r.reason);
                setBusy(null);
              }}
            >
              <Field label="Email petugas">
                {(p) => (
                  <TextInput
                    {...p}
                    type="email"
                    autoComplete="username"
                    placeholder="nama@makassar.go.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="!rounded-[16px] !border-border !bg-[#F8FAFF]"
                  />
                )}
              </Field>
              <Field label="Kata sandi">
                {(p) => (
                  <div className="relative">
                    <TextInput
                      {...p}
                      type={show ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Masukkan kata sandi"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="!rounded-[16px] !border-border !bg-[#F8FAFF] pr-14"
                    />
                    <button
                      type="button"
                      onClick={() => setShow((s) => !s)}
                      aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      aria-pressed={show}
                      className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center rounded-md text-muted hover:text-on-surface"
                    >
                      <Icon name="visibility" size={20} />
                    </button>
                  </div>
                )}
              </Field>

              {error && (
                <p role="alert" className="rounded-[14px] border border-danger bg-danger-soft px-3 py-2.5 text-body-md font-semibold text-on-danger-soft">
                  {error}
                </p>
              )}

              <Button type="submit" size="lg" block disabled={busy !== null} className="!rounded-[16px]">
                {busy === "form" ? "Memeriksa akun…" : "Masuk"}
              </Button>

              <p className="flex items-center gap-2 rounded-full bg-[#EDF3FF] px-3.5 py-2.5 text-label-sm font-normal text-muted">
                <Icon name="shield" size={16} className="shrink-0 text-primary" />
                Kata sandi disimpan sebagai hash scrypt. Setiap serah terima tercatat atas akun Anda.
              </p>
            </form>
          ) : (
            <p className="rounded-[16px] bg-[#EDF3FF] p-3.5 text-body-md text-muted">
              Mode Demo lokal tidak memakai email dan kata sandi. Pilih peran di bawah. Login email aktif saat aplikasi tersambung ke server MySQL.
            </p>
          )}
        </section>

        {mode === "demo" && (
          <section aria-labelledby="judul-cepat" className="flex flex-col gap-2.5">
            <h2 id="judul-cepat" className="px-1 font-display text-title-md font-extrabold text-navy">
              Masuk cepat per peran
            </h2>
            <ul className="flex flex-col gap-2.5">
              {QUICK_ROLES.map((r) => (
                <li key={r.uid}>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => quick(r.uid)}
                    className="mobile-subtle-shadow flex w-full items-center gap-3.5 rounded-[22px] border border-border bg-surface p-3.5 text-left transition-colors duration-100 hover:border-primary hover:bg-[#EDF3FF] disabled:opacity-60"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#EDF3FF] text-primary">
                      <Icon name={ROLE_ICON[r.uid] ?? "person"} size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-title-md font-bold text-navy">{r.label}</span>
                      <span className="block text-label-sm font-normal text-muted">{r.hint}</span>
                    </span>
                    <span className="rounded-full bg-[#EDF3FF] px-3 py-1 text-label-sm font-bold text-primary">
                      {busy === r.uid ? "Masuk…" : "Masuk"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex items-start gap-2.5 rounded-[22px] bg-[#EDF3FF] p-4 text-label-sm font-normal leading-relaxed text-muted">
          <Icon name="info" size={18} className="mt-0.5 shrink-0 text-primary" />
          <span>
            Khusus Petugas Gudang, Petugas Kelurahan, dan Agen Perlinsos. Warga memakai{" "}
            <Link href="/warga" className="font-bold text-primary underline underline-offset-2">
              SAMPAI Warga
            </Link>
            , dan Admin Dinsos memakai dashboard Dinsos.
          </span>
        </div>
      </main>
    </div>
  );
}
