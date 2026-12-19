"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { SimBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { useSederhana } from "@/lib/use-sederhana";

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/warga", label: "Cek status", icon: "search" },
  { href: "/warga/asisten", label: "Asisten", icon: "chat" },
  { href: "/warga/sanggah", label: "Sanggah", icon: "report" },
  { href: "/warga/privasi", label: "Privasi", icon: "shield" },
];

export function WargaShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sederhana, setSederhana] = useSederhana();

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
      <header className="on-navy bg-navy text-on-navy">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/warga" className="rounded-md">
            <Logo sub="Layanan warga · simulasi kanal Lontara+" />
          </Link>
          <button
            type="button"
            aria-pressed={sederhana}
            onClick={() => setSederhana(!sederhana)}
            className={`inline-flex min-h-12 shrink-0 items-center gap-2 rounded-md border px-3 text-label-lg ${sederhana ? "border-on-navy bg-on-navy text-navy" : "border-[#3a4a80] bg-navy-muted text-on-navy hover:bg-[#263870]"}`}
          >
            <Icon name="format_size" size={20} />
            <span className="hidden sm:inline">Tampilan sederhana</span>
            <span className="sm:hidden">Huruf besar</span>
          </button>
        </div>
      </header>
      <main id="konten" className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">
        {children}
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-body-md text-muted">
          <span>
            Prototipe Makassar Hackathon 2026, bukan layanan resmi.{" "}
            <Link href="/warga/privasi" className="text-primary underline underline-offset-4">
              Kebijakan privasi
            </Link>
          </span>
          <SimBadge />
        </div>
      </footer>

      {/* Navigasi bawah: mudah dijangkau ibu jari di ponsel, sama seperti aplikasi petugas. */}
      <nav aria-label="Menu warga" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
        <ul className="mx-auto grid max-w-2xl grid-cols-4">
          {NAV.map((n) => {
            const active = n.href === "/warga" ? pathname === "/warga" : pathname.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 px-1 text-center text-label-sm ${active ? "text-primary" : "text-muted hover:text-on-surface"}`}
                >
                  {active && <span aria-hidden="true" className="absolute inset-x-4 top-0 h-1 rounded-b-sm bg-primary" />}
                  <Icon name={n.icon} size={24} />
                  <span className={active ? "font-bold" : ""}>{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
