"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/lib/app-context";
import { Logo } from "@/components/Logo";
import { SimBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Icon, type IconName } from "@/components/ui/Icon";
import { QUICK_ROLES } from "@/lib/seed/users";

const ROLE_ICON: Record<string, IconName> = { gudang_01: "warehouse", kel_mangasa: "apartment", agen_mangasa_01: "local_shipping", dinsos_01: "dashboard" };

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
    <div className="min-h-dvh">
      <header className="on-navy bg-navy text-on-navy">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-3">
          <Link href="/" className="rounded-md">
            <Logo sub="Portal petugas lapangan" />
          </Link>
          <SimBadge className="!border-white/40 !text-on-navy-muted" />
        </div>
      </header>
      <main id="konten" className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-8">
        <section aria-labelledby="judul-masuk" className="flex flex-col gap-4">
          <h1 id="judul-masuk" className="text-display-sm text-navy">Masuk akun petugas</h1>
          {mode === "server" ? (
            <form
              className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5"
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
                {(p) => <TextInput {...p} type="email" autoComplete="username" placeholder="nama@instansi.go.id" value={email} onChange={(e) => setEmail(e.target.value)} />}
              </Field>
              <Field label="Kata sandi">
                {(p) => (
                  <div className="relative">
                    <TextInput {...p} type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-14" />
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
              <Button type="submit" size="lg" block disabled={busy !== null}>
                {busy === "form" ? "Memeriksa…" : "Masuk"}
              </Button>
              <p className="flex items-center gap-2 text-body-md text-muted">
                <Icon name="shield" size={18} />
                Kata sandi disimpan sebagai hash scrypt di server. Setiap serah terima tercatat atas nama akun Anda.
              </p>
            </form>
          ) : (
            <p className="rounded-lg border border-border bg-surface p-4 text-body-md text-muted">
              Mode Demo lokal tidak memakai email dan kata sandi. Pilih peran di bawah. Login email aktif saat aplikasi tersambung ke server MySQL.
            </p>
          )}
          <p role="alert" className="text-body-md text-danger-strong">
            {error}
          </p>
        </section>

        {mode === "demo" && (
        <section aria-labelledby="judul-cepat" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id="judul-cepat" className="text-headline-md">
              Masuk cepat per peran
            </h2>
          </div>
          <ul className="flex flex-col gap-2">
            {QUICK_ROLES.map((r) => (
              <li key={r.uid}>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => quick(r.uid)}
                  className="flex w-full items-center gap-4 rounded-lg border border-border bg-surface p-4 text-left hover:border-primary hover:bg-primary-soft disabled:opacity-60"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-md bg-primary-soft text-navy">
                    <Icon name={ROLE_ICON[r.uid] ?? "person"} size={22} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-title-md">{r.label}</span>
                    <span className="block text-body-md text-muted">{r.hint}</span>
                  </span>
                  <span className="text-label-lg text-primary-strong">{busy === r.uid ? "Masuk…" : "Masuk"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        )}
      </main>
    </div>
  );
}
