import Link from "next/link";
import { Logo } from "@/components/Logo";
import { SimBadge } from "@/components/ui/Badge";
import { Icon, type IconName } from "@/components/ui/Icon";

const SAMPLE_TRAIL: {
  step: string;
  stage: string;
  detail: string;
  time: string;
  state: "done" | "active";
}[] = [
  {
    step: "01",
    stage: "Gudang Panaikang",
    detail: "Label QR dicetak dan dipindai keluar menuju kelurahan.",
    time: "08.15 WITA",
    state: "done",
  },
  {
    step: "02",
    stage: "Kantor Kel. Bulo Gading",
    detail: "Paket diterima petugas kelurahan dan titik rumah dilengkapi.",
    time: "10.02 WITA",
    state: "done",
  },
  {
    step: "03",
    stage: "Agen Perlinsos",
    detail: "Diantar ke alamat penerima dengan pengecekan radius 50 m.",
    time: "13.40 WITA",
    state: "done",
  },
  {
    step: "04",
    stage: "Tangan Warga · S*** (RT 03)",
    detail: "Foto bukti terima tercatat tanpa menampilkan NIK.",
    time: "14.12 WITA",
    state: "active",
  },
];

const FLOW_STAGES: {
  num: string;
  icon: IconName;
  title: string;
  desc: string;
}[] = [
  {
    num: "01",
    icon: "warehouse",
    title: "Gudang",
    desc: "Cetak stiker QR berisi kode paket acak tanpa NIK, lalu pindai saat barang naik kendaraan.",
  },
  {
    num: "02",
    icon: "apartment",
    title: "Kelurahan",
    desc: "Pindai paket yang tiba di kantor kelurahan dan lengkapi patokan serta pin lokasi rumah.",
  },
  {
    num: "03",
    icon: "local_shipping",
    title: "Agen Perlinsos",
    desc: "Prioritas lansia dan disabilitas otomatis berada di atas; serah terima wajib dalam radius 50 m.",
  },
  {
    num: "04",
    icon: "task_alt",
    title: "Warga & Dinsos",
    desc: "Warga memantau posisi atau mengajukan sanggah; Dinsos menindaklanjuti keterlambatan dan kejanggalan.",
  },
];

const ROLES: {
  href: string;
  icon: IconName;
  label: string;
  title: string;
  desc: string;
  points: string[];
  cta: string;
}[] = [
  {
    href: "/warga",
    icon: "search",
    label: "Masyarakat",
    title: "Cek Status Warga",
    desc: "Dirancang ringan dan ramah lansia untuk memastikan bantuan benar-benar tiba.",
    points: [
      "Lacak memakai kode paket, QR, atau 4 angka kunci",
      "Mode Sederhana: huruf lebih besar dan pembaca suara",
      "Tanya asisten dan kirim laporan sanggah penyaluran",
    ],
    cta: "Buka halaman warga",
  },
  {
    href: "/petugas",
    icon: "qr_code_scanner",
    label: "Lapangan",
    title: "Aplikasi Petugas",
    desc: "Satu alur kerja untuk Petugas Gudang, Kelurahan, dan Agen Perlinsos.",
    points: [
      "Scan QR serah terima dan daftar paket per kelurahan",
      "Rute antar berurutan dengan navigasi dan GPS langsung",
      "Antrean offline otomatis saat sinyal seluler putus",
    ],
    cta: "Buka aplikasi petugas",
  },
  {
    href: "/dinsos",
    icon: "dashboard",
    label: "Pengawasan",
    title: "Dashboard Dinsos",
    desc: "Pantau penyaluran lintas kelurahan secara terpusat dari satu layar.",
    points: [
      "Peta titik serah terima dan daftar paket lewat 24 jam",
      "Deteksi kejanggalan otomatis serta Analisis Gemini",
      "Tambah kelurahan, penerima manual, dan tanggapi sanggah",
    ],
    cta: "Buka dashboard Dinsos",
  },
];

const SAFEGUARDS: {
  icon: IconName;
  title: string;
  desc: string;
}[] = [
  {
    icon: "lock",
    title: "Tanpa kolom NIK di tabel paket",
    desc: "Nama penerima disamarkan, koordinat rumah dipisah di tabel khusus, dan foto wajah tidak pernah disimpan.",
  },
  {
    icon: "database",
    title: "Jejak audit tahan ubah",
    desc: "Riwayat serah terima dan log akses data dijaga trigger MySQL sehingga tidak dapat diubah atau dihapus.",
  },
  {
    icon: "policy",
    title: "Deteksi pola janggal terukur",
    desc: "Menandai klaster GPS 5 paket dalam 15 m, titik serah terima di atas 1 km dari rumah, dan penyelesaian terlalu cepat.",
  },
  {
    icon: "cloud_off",
    title: "Tetap berjalan saat sinyal putus",
    desc: "Catatan lapangan disimpan sementara di perangkat lalu dikirim otomatis begitu koneksi stabil kembali.",
  },
];

const SYSTEM_SPECS: { value: string; label: string; note: string }[] = [
  { value: "2.000", label: "Paket simulasi", note: "Tersedia pada Mode Demo lokal" },
  { value: "50 m", label: "Radius GPS", note: "Batas bawaan saat serah terima" },
  { value: "24 jam", label: "Ambang lambat", note: "Peringatan per tahap penyaluran" },
  { value: "0", label: "Kolom NIK", note: "Pada tabel paket dan stiker QR" },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-background text-on-background">
      {/* Header navigasi tunggal dan bersih */}
      <header className="on-navy sticky top-0 z-40 border-b border-white/10 bg-navy text-on-navy">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="shrink-0 rounded-md" aria-label="Beranda SAMPAI">
            <Logo sub="Kota Makassar" />
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-6 md:flex">
            <a href="#alur" className="text-label-lg text-on-navy-muted transition-colors duration-100 hover:text-on-navy">
              Alur kerja
            </a>
            <a href="#peran" className="text-label-lg text-on-navy-muted transition-colors duration-100 hover:text-on-navy">
              Antarmuka
            </a>
            <a href="#privasi" className="text-label-lg text-on-navy-muted transition-colors duration-100 hover:text-on-navy">
              Privasi &amp; audit
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/akses"
              className="hidden min-h-11 items-center rounded-md border border-white/25 px-3.5 text-label-lg text-on-navy transition-colors duration-100 hover:bg-navy-muted sm:inline-flex"
            >
              Akses cepat
            </Link>
            <Link
              href="/warga"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-primary px-4 text-label-lg text-on-primary transition-colors duration-100 hover:bg-primary-strong"
            >
              <span>Cek status</span>
              <Icon name="chevron_right" size={16} />
            </Link>
          </div>
        </div>
      </header>

      <main id="konten">
        {/* Hero datar berkontras tinggi dengan motif identitas jejak serah terima */}
        <section aria-labelledby="hero-judul" className="on-navy border-b border-navy-muted bg-navy text-on-navy">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:py-20">
            <div className="flex flex-col items-start gap-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-navy-muted px-3 py-1 text-label-sm text-on-navy">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-warning" />
                  Prototipe Makassar Hackathon 2026
                </span>
                <SimBadge className="!border-white/30 !bg-transparent !text-on-navy-muted" />
              </div>

              <h1
                id="hero-judul"
                className="font-display text-[2rem] font-bold leading-[1.15] tracking-[-0.025em] text-on-navy sm:text-[2.625rem] lg:text-[3rem]"
              >
                Bansos barang tercatat dari gudang sampai ke tangan warga.
              </h1>

              <p className="max-w-xl text-body-lg leading-relaxed text-on-navy-muted">
                Perlinsos menentukan siapa yang berhak. <strong className="font-semibold text-on-navy">SAMPAI</strong> memastikan
                bantuannya tiba. Setiap paket membawa kode QR acak tanpa NIK, dipindai di tiap titik perpindahan, dan
                direkam lengkap dengan waktu WITA serta lokasi GPS.
              </p>

              <div className="flex w-full flex-col gap-3 pt-1 sm:w-auto sm:flex-row">
                <Link
                  href="/warga"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-5 text-label-lg text-on-primary transition-colors duration-100 hover:bg-primary-strong"
                >
                  <Icon name="search" size={20} />
                  Cek status paket warga
                </Link>
                <Link
                  href="/akses"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-white/30 bg-transparent px-5 text-label-lg text-on-navy transition-colors duration-100 hover:bg-navy-muted"
                >
                  <Icon name="qr_code_scanner" size={20} />
                  Masuk petugas &amp; Dinsos
                </Link>
              </div>
            </div>

            {/* Motif identitas DESIGN.md: jejak serah terima berantai (contoh alur simulasi) */}
            <aside
              aria-label="Contoh jejak serah terima satu paket"
              className="rounded-xl border border-border bg-surface p-5 text-on-surface sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
                <div>
                  <p className="text-label-sm uppercase tracking-wider text-muted">Contoh alur · Data simulasi</p>
                  <p className="mt-0.5 font-mono text-mono-lg text-navy">PKT-7F3K-21</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-label-sm text-on-success-soft">
                  <Icon name="check_circle" size={14} />
                  Diterima warga
                </span>
              </div>

              <ol className="mt-4">
                {SAMPLE_TRAIL.map((item, idx) => {
                  const isLast = idx === SAMPLE_TRAIL.length - 1;
                  return (
                    <li key={item.step} className="relative flex gap-3.5 pb-4 last:pb-0">
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0 left-[9px] top-5 w-px bg-border"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={`relative z-10 mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                          item.state === "active"
                            ? "border-primary bg-primary"
                            : "border-success bg-success-soft"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            item.state === "active" ? "bg-surface" : "bg-success"
                          }`}
                        />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                          <p className="text-title-md text-navy">{item.stage}</p>
                          <span className="font-mono text-mono-sm text-muted">{item.time}</span>
                        </div>
                        <p className="mt-0.5 text-body-md text-muted">{item.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-label-sm text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Icon name="shield" size={15} className="text-primary" />
                  QR tanpa NIK
                </span>
                <span className="font-mono text-mono-sm">-5,1477 · 119,4327</span>
              </div>
            </aside>
          </div>
        </section>

        {/* Pita parameter sistem yang jujur dan terukur */}
        <section aria-label="Parameter sistem dan cakupan simulasi" className="border-b border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
              {SYSTEM_SPECS.map((item) => (
                <div key={item.label} className="border-l-2 border-primary-soft pl-4">
                  <dt className="text-label-sm text-muted">{item.label}</dt>
                  <dd className="mt-1 font-display text-[1.75rem] font-bold leading-none text-navy tabular-nums">
                    {item.value}
                  </dd>
                  <p className="mt-1.5 text-body-md text-muted">{item.note}</p>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Alur kerja 4 tahap berantai */}
        <section id="alur" aria-labelledby="alur-judul" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-label-sm uppercase tracking-wider text-primary">Alur serah terima</p>
            <h2 id="alur-judul" className="mt-2 text-display-sm text-navy">
              Satu rantai pencatatan dari gudang sampai pintu rumah.
            </h2>
            <p className="mt-3 text-body-lg text-muted">
              Setiap perpindahan status wajib melalui pemindaian sesuai peran sehingga posisi terakhir paket selalu jelas
              dan dapat ditelusuri ulang.
            </p>
          </div>

          <ol className="relative mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {FLOW_STAGES.map((stage) => (
              <li
                key={stage.num}
                className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-primary-soft text-primary">
                    <Icon name={stage.icon} size={20} />
                  </span>
                  <span className="font-mono text-mono-sm font-semibold text-muted">{stage.num}</span>
                </div>
                <h3 className="text-headline-md text-navy">{stage.title}</h3>
                <p className="text-body-md text-muted">{stage.desc}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Tiga antarmuka nyata (tanpa kartu SaaS berlebihan) */}
        <section id="peran" aria-labelledby="peran-judul" className="border-y border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="text-label-sm uppercase tracking-wider text-primary">Tiga antarmuka</p>
                <h2 id="peran-judul" className="mt-2 text-display-sm text-navy">
                  Pilih peran sesuai tugas di lapangan.
                </h2>
              </div>
              <Link
                href="/akses"
                className="inline-flex min-h-11 items-center gap-1.5 text-label-lg text-primary underline-offset-4 hover:underline"
              >
                Atur Mode Demo / MySQL
                <Icon name="chevron_right" size={18} />
              </Link>
            </div>

            <div className="mt-10 divide-y divide-border overflow-hidden rounded-xl border border-border bg-background lg:grid lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              {ROLES.map((role) => (
                <article key={role.href} className="flex flex-col justify-between gap-6 bg-surface p-6">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-navy text-on-navy">
                        <Icon name={role.icon} size={22} />
                      </span>
                      <div>
                        <p className="text-label-sm text-muted">{role.label}</p>
                        <h3 className="text-headline-md text-navy">{role.title}</h3>
                      </div>
                    </div>

                    <p className="mt-4 text-body-md text-on-surface">{role.desc}</p>

                    <ul className="mt-4 flex flex-col gap-2.5 text-body-md text-muted">
                      {role.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <Icon name="check" size={18} className="mt-0.5 shrink-0 text-success" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={role.href}
                    className="inline-flex min-h-12 items-center justify-between rounded-md border border-border-strong bg-surface px-4 text-label-lg text-navy transition-colors duration-100 hover:border-primary hover:bg-primary-soft hover:text-primary-strong"
                  >
                    <span>{role.cta}</span>
                    <Icon name="chevron_right" size={20} />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Privasi, audit, dan ketahanan lapangan */}
        <section id="privasi" aria-labelledby="privasi-judul" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-14">
            <div className="flex flex-col gap-4">
              <p className="text-label-sm uppercase tracking-wider text-primary">Privasi &amp; pengawasan</p>
              <h2 id="privasi-judul" className="text-display-sm text-navy">
                Transparan di lapangan, hemat data pribadi.
              </h2>
              <p className="text-body-lg text-muted">
                Sistem dirancang mengikuti prinsip pelindungan data pribadi (UU PDP). Informasi kelayakan tetap dikelola
                oleh Perlinsos, sementara SAMPAI fokus mencatat perjalanan fisik paket hingga diterima.
              </p>
              <div className="pt-2">
                <Link
                  href="/warga/privasi"
                  className="inline-flex min-h-11 items-center gap-1.5 text-label-lg text-primary underline-offset-4 hover:underline"
                >
                  Baca kebijakan privasi lengkap
                  <Icon name="chevron_right" size={18} />
                </Link>
              </div>
            </div>

            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {SAFEGUARDS.map((item) => (
                <div key={item.title} className="flex items-start gap-4 p-5">
                  <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
                    <Icon name={item.icon} size={20} />
                  </span>
                  <div>
                    <h3 className="text-title-md text-navy">{item.title}</h3>
                    <p className="mt-1 text-body-md text-muted">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pita penutup ringkas dan fungsional */}
        <section aria-labelledby="cta-judul" className="on-navy bg-navy text-on-navy">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:py-14">
            <div className="max-w-xl">
              <h2 id="cta-judul" className="text-headline-lg text-on-navy sm:text-display-sm">
                Uji seluruh alur di Mode Demo atau server MySQL.
              </h2>
              <p className="mt-2 text-body-lg text-on-navy-muted">
                Halaman akses cepat menyediakan pilihan sumber data, tombol atur ulang data demo, dan pintasan ke ketiga
                peran.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Link
                href="/akses"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md bg-primary px-5 text-label-lg text-on-primary transition-colors duration-100 hover:bg-primary-strong"
              >
                Buka akses cepat
                <Icon name="chevron_right" size={20} />
              </Link>
              <Link
                href="/warga"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-white/30 px-5 text-label-lg text-on-navy transition-colors duration-100 hover:bg-navy-muted"
              >
                Cek status warga
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-6 text-body-md text-muted sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <Logo size={28} withText={false} />
            <p>Prototipe Makassar Hackathon 2026 · Tim Rahasia Negara. Bukan layanan resmi pemerintah.</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/akses" className="text-label-lg text-on-surface hover:text-primary hover:underline">
              Akses cepat
            </Link>
            <Link href="/warga" className="text-label-lg text-on-surface hover:text-primary hover:underline">
              Cek status
            </Link>
            <Link href="/warga/privasi" className="text-label-lg text-on-surface hover:text-primary hover:underline">
              Privasi
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
