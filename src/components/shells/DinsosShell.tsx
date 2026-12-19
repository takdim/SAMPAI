"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAppData } from "@/lib/app-context";
import { isDelayed } from "@/lib/domain/rules";
import { Logo } from "@/components/Logo";
import { SimBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ButtonLink, IconButton } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { Dialog } from "@/components/ui/Dialog";

type Item = { href: string; label: string; icon: IconName; count?: number; countTone?: "danger" | "warning" | "info" };

export function DinsosShell({ children }: { children: ReactNode }) {
  const app = useAppData();
  const { user, sessionReady, load, loadError, anomalies, snapshot, now, logout } = app;
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [sheet, setSheet] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("sampai:sidebar") === "ciut");
    } catch {
      /* abaikan */
    }
  }, []);
  useEffect(() => setSheet(false), [pathname]);

  const open = anomalies.filter((a) => a.status !== "RESOLVED").length;
  const late = snapshot.packages.filter((p) => isDelayed(p, now)).length;
  const newDisputes = snapshot.disputes.filter((d) => d.status === "BARU").length;

  const groups: { label: string; items: Item[] }[] = [
    {
      label: "Pemantauan",
      items: [
        { href: "/dinsos", label: "Ringkasan & peta", icon: "dashboard" },
        { href: "/dinsos/anomali", label: "Kejanggalan", icon: "policy", count: open, countTone: "danger" },
        { href: "/dinsos/terlambat", label: "Paket terlambat", icon: "schedule", count: late, countTone: "warning" },
      ],
    },
    { label: "Layanan warga", items: [{ href: "/dinsos/sanggah", label: "Sanggah warga", icon: "report", count: newDisputes, countTone: "info" }] },
    {
      label: "Data & laporan",
      items: [
        { href: "/dinsos/laporan", label: "Laporan otomatis", icon: "description" },
        { href: "/dinsos/penerima", label: "Data Alamat Pengantaran", icon: "location_on" },
        { href: "/dinsos/pengaturan", label: "Pengaturan antar", icon: "pin_drop" },
        { href: "/dinsos/akses", label: "Log akses data", icon: "visibility" },
      ],
    },
  ];

  const isActive = (href: string) => (href === "/dinsos" ? pathname === "/dinsos" : pathname.startsWith(href));

  const nav = (compact: boolean) => (
    <nav aria-label="Navigasi Dinsos" className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.label}>
          {!compact && <p className="px-3 pb-1 text-label-sm text-on-navy-muted">{g.label}</p>}
          <ul className="flex flex-col gap-1">
            {g.items.map((it) => {
              const active = isActive(it.href);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={compact ? `${it.label}${it.count ? `, ${it.count}` : ""}` : undefined}
                    title={compact ? it.label : undefined}
                    className={`relative flex min-h-12 items-center gap-3 rounded-md px-3 text-label-lg ${
                      active ? "bg-on-navy font-bold text-navy" : "text-on-navy hover:bg-navy-muted"
                    } ${compact ? "justify-center" : ""}`}
                  >
                    <Icon name={it.icon} size={22} />
                    {!compact && <span className="flex-1">{it.label}</span>}
                    {it.count !== undefined && it.count > 0 && (
                      <span
                        className={`min-w-6 rounded-full px-1.5 text-center text-label-sm ${
                          it.countTone === "danger" ? "bg-danger-strong text-white" : it.countTone === "warning" ? "bg-warning text-on-warning" : "bg-primary-soft text-navy"
                        } ${compact ? "absolute right-1 top-1" : ""}`}
                      >
                        {it.count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  if (!sessionReady) return <div className="p-6"><LoadingState what="sesi" /></div>;
  if (!user || user.role !== "admin_dinsos") {
    return (
      <main id="konten" className="mx-auto flex max-w-lg flex-col gap-4 p-6">
        <Logo />
        <h1 className="text-headline-lg">Dashboard Dinsos</h1>
        <EmptyState icon="lock" title="Khusus Admin Dinsos" action={<ButtonLink href="/petugas/login" icon="person">Masuk sebagai Admin Dinsos</ButtonLink>}>
          {user ? `Anda masuk sebagai ${user.name}. ` : ""}Dashboard berisi data serah terima dan foto bukti, sehingga hanya bisa dibuka oleh akun Admin Dinsos.
        </EmptyState>
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh">
      <aside className={`on-navy no-print sticky top-0 hidden h-dvh shrink-0 flex-col gap-6 overflow-y-auto bg-navy p-3 text-on-navy lg:flex ${collapsed ? "w-20" : "w-60"}`}>
        <div className={`flex items-center ${collapsed ? "justify-center" : "justify-between"} gap-2 pt-1`}>
          <Link href="/dinsos" className="rounded-md" aria-label={collapsed ? "SAMPAI, ringkasan Dinsos" : undefined}>
            <Logo size={32} withText={!collapsed} sub="Dinsos Kota Makassar" />
          </Link>
        </div>
        {nav(collapsed)}
        <div className="mt-auto flex flex-col gap-2">
          {!collapsed && (
            <p className="px-3 text-label-sm text-on-navy-muted">
              Triwulan IV 2026
            </p>
          )}
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={() => {
              setCollapsed((c) => {
                try {
                  localStorage.setItem("sampai:sidebar", c ? "lebar" : "ciut");
                } catch {
                  /* abaikan */
                }
                return !c;
              });
            }}
            className={`flex min-h-12 items-center gap-3 rounded-md px-3 text-label-lg text-on-navy-muted hover:bg-navy-muted ${collapsed ? "justify-center" : ""}`}
            aria-label={collapsed ? "Lebarkan menu samping" : "Ciutkan menu samping"}
          >
            <Icon name={collapsed ? "menu" : "menu_open"} size={22} />
            {!collapsed && "Ciutkan menu"}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-surface px-4 py-2 lg:px-6">
          <IconButton icon="menu" label="Buka menu navigasi" className="lg:hidden" onClick={() => setSheet(true)} aria-expanded={sheet} />
          <p className="min-w-0 flex-1 truncate text-body-md text-muted">
            <span className="text-on-surface">{user.name}</span> · Dinas Sosial Kota Makassar
          </p>
          <SimBadge className="hidden sm:inline-flex" />
          <IconButton icon="logout" label="Keluar" onClick={() => void logout()} />
        </header>
        <main id="konten" className="flex-1 px-4 py-6 lg:px-8">
          {load === "error" ? (
            <ErrorState title="Data penyaluran gagal dimuat">{loadError} Periksa koneksi ke server MySQL, lalu muat ulang.</ErrorState>
          ) : load !== "ready" ? (
            <LoadingState what="data penyaluran" />
          ) : (
            children
          )}
        </main>
      </div>

      <Dialog open={sheet} onClose={() => setSheet(false)} title="Menu Dinsos">
        <div className="on-navy -m-5 bg-navy p-4 text-on-navy">{nav(false)}</div>
      </Dialog>
    </div>
  );
}
