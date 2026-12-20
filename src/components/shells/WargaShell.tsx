"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SimBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useSederhana } from "@/lib/use-sederhana";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/warga", label: "Cek status", icon: "search" },
  { href: "/warga/asisten", label: "Asisten", icon: "chat" },
  { href: "/warga/sanggah", label: "Sanggah", icon: "report" },
  { href: "/warga/privasi", label: "Privasi", icon: "lock" },
];

export function WargaShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sederhana, setSederhana] = useSederhana();

  return (
    <div className="flex min-h-dvh flex-col bg-background pb-[calc(5rem+env(safe-area-inset-bottom))]">
      {/* Hero Navy melengkung, selaras aplikasi mobile SAMPAI Warga */}
      <header className="on-navy mobile-hero rounded-b-[24px]">
        <div className="relative z-10 mx-auto flex max-w-2xl items-center gap-3 px-4 pb-6 pt-4">
          <Link
            href="/warga"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl"
          >
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] bg-primary text-on-primary"
            >
              <Icon name="shield" size={26} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-display text-[1.3125rem] font-extrabold leading-tight tracking-tight text-on-navy">
                SAMPAI Warga
              </span>
              <span className="mt-0.5 block truncate text-label-sm font-normal text-on-navy-muted">
                Cek paket &amp; sanggah
              </span>
            </span>
          </Link>
          <button
            type="button"
            aria-pressed={sederhana}
            aria-label="Tampilan sederhana untuk lansia: perbesar huruf dan aktifkan pembaca suara"
            onClick={() => setSederhana(!sederhana)}
            className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full px-3 text-label-sm font-bold transition-colors duration-100 ${
              sederhana
                ? "bg-warning text-on-warning"
                : "bg-navy-muted text-on-navy hover:bg-[#263870]"
            }`}
          >
            <Icon name="format_size" size={18} />
            <span className="hidden sm:inline">
              {sederhana ? "Sederhana: ON" : "Sederhana"}
            </span>
            <span className="sm:hidden">
              {sederhana ? "ON" : "Besar"}
            </span>
          </button>
        </div>
      </header>

      <main id="konten" className="mx-auto w-full max-w-2xl flex-1 px-4 py-5">
        {children}
      </main>

      <footer className="mx-auto w-full max-w-2xl px-4 pb-4 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-body-md text-muted">
          <span>
            Prototipe Makassar Hackathon 2026, bukan layanan resmi.{" "}
            <Link href="/warga/privasi" className="text-primary underline underline-offset-4">
              Kebijakan privasi
            </Link>
          </span>
          <SimBadge />
        </div>
      </footer>

      {/* Navigasi bawah datar dengan indikator garis biru di atas (selaras mobile-warga) */}
      <nav
        aria-label="Menu warga"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-4 pt-1">
          {NAV.map((n) => {
            const active =
              n.href === "/warga" ? pathname === "/warga" : pathname.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 px-1 text-center text-[0.6875rem] leading-tight transition-colors duration-100 ${
                    sederhana ? "min-h-16" : "min-h-14"
                  } ${
                    active ? "font-extrabold text-primary" : "font-semibold text-muted hover:text-on-surface"
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-[22%] -top-1 h-[3px] rounded-b-[3px] bg-primary"
                    />
                  )}
                  <Icon name={n.icon} size={sederhana ? 26 : 22} />
                  <span>{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
