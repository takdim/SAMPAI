"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp } from "@/lib/app-context";
import { ROLE_LABEL } from "@/lib/domain/status";
import { Icon, type IconName } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/States";

const PILL_NAV: { href: string; label: string; icon: IconName; agenOnly?: boolean }[] = [
  { href: "/petugas", label: "Beranda", icon: "list_alt" },
  { href: "/petugas/rute", label: "Rute", icon: "near_me", agenOnly: true },
  { href: "/petugas/riwayat", label: "Profil", icon: "person" },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function PetugasShell({ children }: { children: ReactNode }) {
  const { user, sessionReady, mode, logout, online, queue } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === "/petugas/login";
  const isHome = pathname === "/petugas";
  const isScan = pathname.startsWith("/petugas/scan");
  const staff = user && user.role !== "admin_dinsos";
  const pending = queue.filter((q) => q.actor_uid === user?.uid).length;
  const nav = PILL_NAV.filter((n) => !n.agenOnly || user?.role === "agen_perlinsos");

  useEffect(() => {
    if (sessionReady && !staff && !isLogin) router.replace("/petugas/login");
  }, [sessionReady, staff, isLogin, router]);

  if (isLogin) return <>{children}</>;

  const shortName = user ? user.name.split(" ").slice(0, 2).join(" ") : "Petugas";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {/* Header Navy melengkung dengan pill kaca (selaras mobile/HomeScreen) */}
      <header className={`on-navy mobile-hero ${isHome ? "rounded-b-[32px] pb-[60px]" : "rounded-b-[24px] pb-5"}`}>
        <div className="relative z-10 mx-auto max-w-xl px-4 pt-3">
          {isHome ? (
            <div className="flex items-center justify-between gap-2">
              <div className="mobile-glass-pill shrink-0">
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${online ? "bg-success" : "bg-warning"}`}
                />
                <span className="max-w-[168px] truncate text-[0.8125rem] font-bold text-on-navy">
                  {online
                    ? user?.kelurahan
                      ? `Kel. ${user.kelurahan}`
                      : "SAMPAI Makassar"
                    : `Offline${pending ? ` · ${pending}` : ""}`}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <Link
                  href="/petugas/riwayat"
                  className="mobile-glass-pill min-h-10 !pl-1.5 !pr-1.5 min-[380px]:!pr-3 hover:bg-white/20"
                  aria-label="Buka profil dan riwayat petugas"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[0.6875rem] font-extrabold text-navy">
                    {user ? getInitials(user.name) : "P"}
                  </span>
                  <span className="hidden max-w-[116px] truncate text-[0.8125rem] font-bold text-on-navy min-[380px]:inline">
                    {shortName}
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label="Keluar dari akun petugas"
                  title="Keluar dari akun petugas"
                  onClick={async () => {
                    await logout();
                    router.replace("/petugas/login");
                  }}
                  className="mobile-glass-pill h-10 w-10 justify-center !p-0 text-on-navy hover:bg-white/20"
                >
                  <Icon name="logout" size={18} />
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                href="/petugas"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-primary text-on-primary"
                aria-label="SAMPAI Petugas, ke beranda tugas"
              >
                <Icon name="local_shipping" size={22} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-title-md font-extrabold text-on-navy">
                  {user ? ROLE_LABEL[user.role] : "Petugas"}
                </p>
                <p className="truncate text-label-sm font-normal text-on-navy-muted">
                  {user?.kelurahan ? `Kel. ${user.kelurahan}` : user?.name ?? "Memuat sesi"}
                </p>
              </div>
              <span
                role="status"
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-label-sm ${
                  online ? "bg-success-soft text-on-success-soft" : "bg-warning text-on-warning"
                }`}
              >
                <Icon name={online ? "cloud_done" : "cloud_off"} size={14} />
                {online ? "Online" : `Offline${pending ? ` · ${pending}` : ""}`}
              </span>
              <button
                type="button"
                aria-label="Keluar dari akun petugas"
                title="Keluar dari akun petugas"
                onClick={async () => {
                  await logout();
                  router.replace("/petugas/login");
                }}
                className="mobile-glass-pill h-10 w-10 shrink-0 justify-center !p-0 text-on-navy hover:bg-white/20"
              >
                <Icon name="logout" size={18} />
              </button>
            </div>
          )}

          {mode === "demo" && (
            <p className="mt-2.5 rounded-full bg-white/10 px-3 py-1 text-center text-label-sm text-on-navy-muted">
              Mode Demo · tersimpan di perangkat ini
            </p>
          )}
        </div>
      </header>

      <main
        id="konten"
        className={`relative z-10 mx-auto w-full max-w-xl flex-1 px-4 pb-28 ${isHome ? "pt-0" : "pt-4"}`}
      >
        {!sessionReady || !staff ? <LoadingState what="sesi petugas" /> : children}
      </main>

      {/* Dock navigasi melayang + tombol QR bulat (selaras mobile/FloatingTabBar) */}
      {staff && (
        <nav
          aria-label="Navigasi petugas"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 px-4"
        >
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <ul className="mobile-floating-shadow pointer-events-auto flex h-16 flex-1 items-center justify-around rounded-full bg-navy px-2">
              {nav.map((n) => {
                const active =
                  n.href === "/petugas" ? pathname === "/petugas" : pathname.startsWith(n.href);
                const showQueueBadge = n.href === "/petugas/riwayat" && pending > 0;
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      aria-label={n.label}
                      className={`relative flex h-12 min-w-[52px] items-center justify-center gap-2 rounded-full transition-colors duration-100 ${
                        active
                          ? "bg-primary px-4 text-on-primary"
                          : "px-3 text-on-navy-muted hover:text-on-navy"
                      }`}
                    >
                      <span className="relative flex items-center justify-center">
                        <Icon name={n.icon} size={22} />
                        {showQueueBadge && (
                          <span className="absolute -right-2.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-warning px-1 text-[0.625rem] font-extrabold text-on-warning">
                            {pending > 9 ? "9+" : pending}
                            <span className="sr-only"> menunggu sinkron</span>
                          </span>
                        )}
                      </span>
                      {active && (
                        <span className="text-[0.875rem] font-bold">{n.label}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Link
              href="/petugas/scan"
              aria-current={isScan ? "page" : undefined}
              aria-label="Scan QR Paket"
              title="Scan QR Paket"
              className={`mobile-floating-shadow pointer-events-auto flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-transform duration-100 active:scale-95 ${
                isScan ? "border-[3px] border-surface bg-primary-strong" : "hover:bg-primary-strong"
              }`}
            >
              <Icon name="qr_code_scanner" size={27} />
            </Link>
          </div>
        </nav>
      )}
    </div>
  );
}
