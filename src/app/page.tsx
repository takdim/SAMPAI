import Link from "next/link";
import { CustodyTrail, type TrailStep } from "@/components/CustodyTrail";
import { Badge, PackageCode, SimBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";

const ENTRIES: {
  href: string;
  icon: IconName;
  iconClass: string;
  title: string;
  hint: string;
}[] = [
  {
    href: "/warga",
    icon: "search",
    iconClass: "bg-[#EDF3FF] text-primary",
    title: "Cek Status Warga",
    hint: "Kode QR, 4 angka, sanggah",
  },
  {
    href: "/petugas",
    icon: "qr_code_scanner",
    iconClass: "bg-warning-soft text-on-warning-soft",
    title: "Aplikasi Petugas",
    hint: "Scan QR, rute GPS, offline",
  },
  {
    href: "/dinsos",
    icon: "dashboard",
    iconClass: "bg-success-soft text-on-success-soft",
    title: "Dashboard Dinsos",
    hint: "Peta realisasi & audit",
  },
];

const PODIUM_STAGES: {
  step: string;
  label: string;
  tag: string;
  value: string;
  barClass: string;
  textClass: string;
  heightClass: string;
  icon: IconName;
  highlight?: boolean;
}[] = [
  {
    step: "01",
    label: "Gudang",
    tag: "QR",
    value: "Acak",
    barClass: "bg-warning",
    textClass: "text-on-warning",
    heightClass: "h-[96px]",
    icon: "warehouse",
  },
  {
    step: "02",
    label: "Kelurahan",
    tag: "ALAMAT",
    value: "Pin",
    barClass: "bg-primary",
    textClass: "text-on-primary",
    heightClass: "h-[118px]",
    icon: "apartment",
  },
  {
    step: "03",
    label: "Agen Antar",
    tag: "RADIUS",
    value: "50 m",
    barClass: "bg-success",
    textClass: "text-on-primary",
    heightClass: "h-[140px]",
    icon: "local_shipping",
    highlight: true,
  },
];

const SAFEGUARD_CHIPS: { icon: IconName; label: string; cls: string }[] = [
  { icon: "lock", label: "Tanpa kolom NIK", cls: "bg-[#EDF3FF] text-navy" },
  { icon: "database", label: "Audit tahan ubah", cls: "bg-success-soft text-on-success-soft" },
  { icon: "cloud_off", label: "Jalan saat offline", cls: "bg-warning-soft text-on-warning-soft" },
];

const SAMPLE_STEPS: TrailStep[] = [
  {
    key: "gudang",
    title: "Gudang Panaikang",
    icon: "warehouse",
    time: Date.parse("2026-12-20T08:15:00+08:00"),
    tone: "done",
  },
  {
    key: "kelurahan",
    title: "Kantor Kel. Bulo Gading",
    icon: "apartment",
    time: Date.parse("2026-12-20T10:02:00+08:00"),
    tone: "done",
  },
  {
    key: "agen",
    title: "Agen Perlinsos · radius 50 m",
    icon: "local_shipping",
    time: Date.parse("2026-12-20T13:40:00+08:00"),
    tone: "done",
  },
  {
    key: "warga",
    title: "Diterima Warga · S*** (RT 03)",
    icon: "check_circle",
    time: Date.parse("2026-12-20T14:12:00+08:00"),
    tone: "current",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-on-background">
      {/* Hero Navy melengkung selaras PetugasShell & WargaShell */}
      <header className="on-navy mobile-hero rounded-b-[32px] lg:rounded-b-[40px]">
        <div className="relative z-10 mx-auto max-w-5xl px-4 pb-[72px] pt-4 sm:px-6 lg:pb-[84px] lg:pt-5">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/"
              aria-label="Beranda SAMPAI Kota Makassar"
              className="mobile-glass-pill min-h-11 shrink-0 !py-1.5 !pl-1.5 !pr-3.5 transition-colors hover:bg-white/20"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[11px] bg-primary text-on-primary"
              >
                <Icon name="shield" size={18} />
              </span>
              <span className="font-display text-[0.9375rem] font-extrabold tracking-tight text-on-navy">
                SAMPAI
              </span>
              <span className="hidden text-[0.8125rem] font-medium text-on-navy-muted sm:inline">
                · Makassar
              </span>
            </Link>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/akses"
                className="mobile-glass-pill hidden min-h-11 text-[0.8125rem] font-bold text-on-navy transition-colors hover:bg-white/20 sm:inline-flex"
              >
                Akses cepat
              </Link>
              <Link
                href="/warga"
                className="inline-flex min-h-11 items-center gap-1 rounded-full bg-primary px-4 text-[0.8125rem] font-bold text-on-primary transition-colors hover:bg-primary-strong"
              >
                <span>Cek status</span>
                <Icon name="chevron_right" size={16} />
              </Link>
            </div>
          </div>

          <div className="mx-auto mt-8 flex max-w-2xl flex-col items-center text-center sm:mt-10 lg:mt-12">
            <h1 className="font-display text-[1.9375rem] font-extrabold leading-[1.12] tracking-[-0.025em] text-on-navy sm:text-[2.5rem] lg:text-[2.875rem]">
              Bansos tercatat dari gudang sampai pintu warga.
            </h1>
            <p className="mt-3 max-w-lg text-body-lg leading-relaxed text-on-navy-muted">
              QR acak tanpa NIK, dipindai di tiap serah terima lengkap dengan waktu WITA dan titik GPS.
            </p>
            <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:items-center sm:gap-3">
              <Link
                href="/warga"
                className="mobile-floating-shadow inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-label-lg font-bold text-on-primary transition-colors hover:bg-primary-strong"
              >
                <Icon name="search" size={19} />
                Cek status paket
              </Link>
              <Link
                href="/petugas"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/14 px-6 text-label-lg font-bold text-on-navy transition-colors hover:bg-white/22"
              >
                <Icon name="qr_code_scanner" size={19} />
                Masuk petugas
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main id="konten" className="mx-auto w-full max-w-5xl flex-1 px-4 pb-8 sm:px-6">
        {/* Kartu melayang: 3 pintu antarmuka utama */}
        <section
          aria-label="Pilih antarmuka SAMPAI"
          className="mobile-card-shadow relative z-10 -mt-12 rounded-[28px] border border-border bg-surface p-4 sm:p-5 lg:-mt-14"
        >
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-[1rem] font-extrabold text-navy">
              Pilih Antarmuka
            </h2>
            <Link href="/akses" className="text-label-sm font-bold text-primary hover:underline">
              Mode Demo / MySQL &gt;
            </Link>
          </div>

          <div className="grid gap-2.5 md:grid-cols-3">
            {ENTRIES.map((e) => (
              <Link
                key={e.href}
                href={e.href}
                className="group flex items-center gap-3 rounded-[20px] border border-border bg-background p-3.5 transition-colors duration-100 hover:border-primary hover:bg-surface"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${e.iconClass}`}
                >
                  <Icon name={e.icon} size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-title-md font-extrabold text-navy">
                    {e.title}
                  </span>
                  <span className="block truncate text-label-sm font-normal text-muted">
                    {e.hint}
                  </span>
                </span>
                <Icon
                  name="chevron_right"
                  size={20}
                  className="shrink-0 text-muted transition-colors group-hover:text-primary"
                />
              </Link>
            ))}
          </div>
        </section>

        {/* Satu blok visual: podium alur + contoh CustodyTrail asli */}
        <section
          aria-label="Alur penyaluran dan contoh jejak paket"
          className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch"
        >
          <div className="mobile-card-shadow flex flex-col justify-between gap-4 rounded-[28px] border border-border bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="font-display text-[1.125rem] font-extrabold text-navy">
                Alur 3 Tahap
              </h2>
              <Link
                href="/warga/privasi"
                className="text-label-sm font-bold text-primary hover:underline"
              >
                Privasi &gt;
              </Link>
            </div>

            <div className="relative flex flex-1 items-end justify-between gap-2.5 overflow-hidden rounded-[22px] bg-navy px-3 pt-6 sm:px-5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-14 h-[180px] w-[180px] rounded-full bg-primary opacity-20"
              />
              {PODIUM_STAGES.map((stage) => (
                <div
                  key={stage.step}
                  className="relative z-10 flex min-w-0 flex-1 flex-col items-center gap-1.5"
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-full bg-surface text-navy ${
                      stage.highlight ? "border-2 border-warning" : ""
                    }`}
                  >
                    <Icon name={stage.icon} size={20} />
                  </span>
                  <span className="max-w-full truncate text-center text-[0.75rem] font-bold text-on-navy">
                    {stage.step} · {stage.label}
                  </span>
                  <div
                    className={`flex w-full flex-col items-center justify-center rounded-t-[14px] px-1 py-2 ${stage.heightClass} ${stage.barClass}`}
                  >
                    <span className={`text-[0.625rem] font-extrabold opacity-90 ${stage.textClass}`}>
                      {stage.tag}
                    </span>
                    <span
                      className={`mt-0.5 font-display text-[1.125rem] font-extrabold leading-none sm:text-[1.25rem] ${stage.textClass}`}
                    >
                      {stage.value}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <ul className="flex flex-wrap gap-2">
              {SAFEGUARD_CHIPS.map((c) => (
                <li
                  key={c.label}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.75rem] font-bold ${c.cls}`}
                >
                  <Icon name={c.icon} size={14} />
                  {c.label}
                </li>
              ))}
            </ul>
          </div>

          <aside
            aria-label="Contoh jejak serah terima paket PKT-7F3K-21"
            className="mobile-card-shadow flex flex-col gap-4 rounded-[28px] border border-border bg-surface p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#EDF3FF] px-3 py-1">
                  <PackageCode code="PKT-7F3K-21" size="sm" />
                </span>
                <SimBadge />
              </div>
              <Badge tone="success" icon="check_circle">
                Diterima
              </Badge>
            </div>

            <div className="flex flex-1 items-center border-t border-border pt-4">
              <CustodyTrail
                steps={SAMPLE_STEPS}
                label="Contoh jejak serah terima paket PKT-7F3K-21"
              />
            </div>
          </aside>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 pb-6 pt-2 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-body-md text-muted">
          <p>Prototipe Makassar Hackathon 2026 · Tim Rahasia Negara. Bukan layanan resmi pemerintah.</p>
          <div className="flex items-center gap-4">
            <Link href="/akses" className="text-label-sm font-bold text-on-surface hover:text-primary hover:underline">
              Akses cepat
            </Link>
            <Link href="/warga/privasi" className="text-label-sm font-bold text-on-surface hover:text-primary hover:underline">
              Privasi
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
