"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAppData } from "@/lib/app-context";
import { isDelayed, stageAgeMs } from "@/lib/domain/rules";
import { formatAngka, formatDateKey, formatDurasi, formatWita, witaDateKey } from "@/lib/domain/format";
import { navigationUrl } from "@/lib/domain/location";
import { ROLE_LABEL } from "@/lib/domain/status";
import { useKelurahanOptions } from "@/lib/use-kelurahan";
import type { AppUser, Package, RecipientLocation } from "@/lib/domain/types";
import { Badge, DelayBadge, PackageCode, PriorityBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { Icon, type IconName } from "@/components/ui/Icon";
import { HomeHint } from "@/components/HomeHint";

export default function PetugasHome() {
  const app = useAppData();
  const { user, load, loadError } = app;
  if (!user) return null;
  if (load === "error") {
    return (
      <div className="-mt-10">
        <ErrorState title="Data paket gagal dimuat">
          {loadError} Periksa koneksi lalu muat ulang halaman.
        </ErrorState>
      </div>
    );
  }
  if (load !== "ready") {
    return (
      <div className="-mt-10">
        <LoadingState what="daftar paket" />
      </div>
    );
  }
  if (user.role === "petugas_gudang") return <GudangHome user={user} />;
  if (user.role === "petugas_kelurahan") return <KelurahanHome user={user} />;
  return <AgenHome user={user} />;
}

/* ---------- Komponen Bersama Selaras Mobile ---------- */

function ProgressHeroCard({
  bigNumber,
  pillText,
  pillTone,
  subtitle,
  ratio,
  icon,
  roleLabel,
}: {
  bigNumber: string;
  pillText: string;
  pillTone: "warning" | "info" | "success";
  subtitle: string;
  ratio: number;
  icon: IconName;
  roleLabel: string;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const pct = clamped > 0 ? Math.max(6, Math.round(clamped * 100)) : 0;

  return (
    <section
      aria-label="Progres tugas hari ini"
      className="mobile-card-shadow -mt-11 rounded-[28px] border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[1.375rem] font-extrabold tracking-tight text-navy">
              {bigNumber}
            </h1>
            <Badge tone={pillTone}>{pillText}</Badge>
          </div>
          <p className="mt-1 text-label-sm font-medium text-muted">{subtitle}</p>
          <div
            role="progressbar"
            aria-valuenow={Math.round(clamped * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-[9px] w-full overflow-hidden rounded-full bg-primary-soft"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-1">
          <div className="flex h-[64px] w-[64px] items-center justify-center rounded-[22px] bg-[#EDF3FF]">
            <div className="flex h-[48px] w-[48px] items-center justify-center rounded-[16px] bg-primary-soft text-primary">
              <Icon name={icon} size={26} />
            </div>
          </div>
          <span className="max-w-[68px] truncate text-[0.6875rem] font-bold text-muted">
            {roleLabel.split(" ")[0]}
          </span>
        </div>
      </div>
    </section>
  );
}

interface PodiumCol {
  rankLabel: string;
  title: string;
  value: number;
  colorClass: string;
  isWarning?: boolean;
  icon: IconName;
}

function OverviewPodiumCard({
  title,
  linkHref,
  linkLabel,
  columns,
}: {
  title: string;
  linkHref: string;
  linkLabel: string;
  columns: PodiumCol[];
}) {
  const maxVal = Math.max(1, ...columns.map((c) => c.value));

  return (
    <section className="mobile-card-shadow flex flex-col gap-3 rounded-[28px] border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-display text-[1.125rem] font-extrabold text-navy">{title}</h2>
        <Link href={linkHref} className="text-body-md font-bold text-primary hover:underline">
          {linkLabel} &gt;
        </Link>
      </div>

      <div className="relative flex items-end justify-between gap-2 overflow-hidden rounded-[22px] bg-navy px-3 pt-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-8 -top-14 h-[180px] w-[180px] rounded-full bg-primary opacity-20"
        />
        {columns.map((col) => {
          const height = Math.round(58 + (col.value / maxVal) * 50);
          const isTop = col.value > 0 && col.value === maxVal;
          const textCls = col.isWarning ? "text-on-warning" : "text-on-primary";
          return (
            <div key={col.title} className="relative z-10 flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-full bg-surface text-navy ${
                  isTop ? "border-2 border-warning" : ""
                }`}
              >
                <Icon name={col.icon} size={20} />
              </span>
              <span className="max-w-full truncate text-center text-[0.75rem] font-bold text-on-navy">
                {col.title}
              </span>
              <div
                style={{ height: `${height}px` }}
                className={`flex w-full flex-col items-center justify-center rounded-t-[14px] px-1 py-2 ${col.colorClass}`}
              >
                <span className={`text-[0.625rem] font-extrabold opacity-90 ${textCls}`}>
                  {col.rankLabel}
                </span>
                <span className={`mt-0.5 font-mono text-[1.25rem] font-extrabold leading-none tabular-nums ${textCls}`}>
                  {formatAngka(col.value)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function QueueBanner() {
  const { queue, user } = useAppData();
  const mine = queue.filter((q) => q.actor_uid === user?.uid).length;
  if (!mine) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-[16px] border border-warning bg-warning-soft p-3.5 text-on-warning-soft">
      <Icon name="cloud_off" size={20} className="mt-0.5 shrink-0" />
      <p className="text-body-md font-semibold">
        {mine} aksi tersimpan offline di perangkat dan akan dikirim otomatis saat sinyal stabil.
      </p>
    </div>
  );
}

function GridIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4 4h7v7H4V4zm9 0h7v7h-7V4zM4 13h7v7H4v-7zm9 0h7v7h-7v-7z" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4 6h16v2H4V6zm0 5h16v2H4v-2zm0 5h16v2H4v-2z" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/* ---------- Petugas Gudang ---------- */
function GudangHome({ user }: { user: AppUser }) {
  const { snapshot, now, mode } = useAppData();
  const { kelurahanList } = useKelurahanOptions(mode);
  const today = witaDateKey(now);
  const rows = useMemo(() => {
    const names = new Map<string, { id: string; name: string }>();
    for (const k of kelurahanList) {
      const key = k.name.trim().toLowerCase();
      if (key && !names.has(key)) names.set(key, { id: k.id, name: k.name });
    }
    for (const p of snapshot.packages) {
      const key = p.kelurahan.trim().toLowerCase();
      if (key && !names.has(key)) {
        names.set(key, {
          id: key.replace(/[^a-z0-9]+/g, "-"),
          name: p.kelurahan,
        });
      }
    }
    return Array.from(names.values())
      .map((k) => {
        const list = snapshot.packages.filter(
          (p) => p.kelurahan.trim().toLowerCase() === k.name.trim().toLowerCase(),
        );
        const ids = new Set(list.map((p) => p.id));
        return {
          kel: k,
          waiting: list.filter((p) => p.status === "TERVALIDASI").length,
          outToday: snapshot.logs.filter(
            (l) =>
              l.status_after === "KELUAR_GUDANG" &&
              witaDateKey(l.timestamp) === today &&
              ids.has(l.package_id),
          ).length,
        };
      })
      .sort((a, b) => b.waiting - a.waiting || a.kel.name.localeCompare(b.kel.name, "id"));
  }, [kelurahanList, snapshot, today]);

  const totalWaiting = rows.reduce((s, r) => s + r.waiting, 0);
  const totalOut = rows.reduce((s, r) => s + r.outToday, 0);
  const waitingKel = rows.filter((r) => r.waiting > 0);
  const top3 = waitingKel.slice(0, 3);
  const denom = totalWaiting + totalOut;

  return (
    <div className="flex flex-col gap-5">
      <ProgressHeroCard
        bigNumber={`${formatAngka(totalOut)} Berangkat`}
        pillText={`${formatAngka(totalWaiting)} Menunggu`}
        pillTone={totalWaiting > 0 ? "warning" : "success"}
        subtitle={`Gudang Panaikang · ${waitingKel.length} kelurahan antre`}
        ratio={denom > 0 ? totalOut / denom : 0}
        icon="inventory_2"
        roleLabel={ROLE_LABEL[user.role]}
      />

      <QueueBanner />

      <OverviewPodiumCard
        title="Antrean Kelurahan"
        linkHref="/petugas/scan"
        linkLabel="Scan QR"
        columns={[
          {
            rankLabel: "#2",
            title: top3[1] ? `Kel. ${top3[1].kel.name}` : "Kelurahan 2",
            value: top3[1]?.waiting ?? 0,
            colorClass: "bg-primary",
            icon: "apartment",
          },
          {
            rankLabel: "#1",
            title: top3[0] ? `Kel. ${top3[0].kel.name}` : "Kelurahan 1",
            value: top3[0]?.waiting ?? 0,
            colorClass: "bg-warning",
            isWarning: true,
            icon: "warehouse",
          },
          {
            rankLabel: "#3",
            title: top3[2] ? `Kel. ${top3[2].kel.name}` : "Kelurahan 3",
            value: top3[2]?.waiting ?? 0,
            colorClass: "bg-success",
            icon: "location_on",
          },
        ]}
      />

      <section aria-labelledby="batch" className="flex flex-col gap-3">
        <div>
          <h2 id="batch" className="font-display text-[1.1875rem] font-extrabold text-navy">
            Menunggu Berangkat{" "}
            <span className="text-[1rem] font-bold text-muted">({formatAngka(totalWaiting)})</span>
          </h2>
          <p className="mt-0.5 text-body-md text-muted">
            QR hanya berisi kode paket acak, tanpa NIK. Cetak lalu tempel pada karung/kardus.
          </p>
        </div>

        <ul className="flex flex-col gap-2.5">
          {rows.map((r, idx) => (
            <li
              key={r.kel.id}
              className="mobile-card-shadow flex items-center gap-3 rounded-[22px] border border-border bg-surface p-3.5"
            >
              <span
                className={`flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] ${
                  idx === 0 && r.waiting > 0
                    ? "bg-warning-soft text-on-warning-soft"
                    : "bg-[#EDF3FF] text-primary"
                }`}
              >
                <Icon name="apartment" size={21} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-title-md font-bold text-navy">Kel. {r.kel.name}</p>
                <p className="text-label-sm font-normal text-muted">
                  {formatAngka(r.waiting)} menunggu · {formatAngka(r.outToday)} keluar hari ini
                </p>
              </div>
              {r.waiting > 0 ? (
                <Link
                  href={`/petugas/gudang/cetak?kel=${encodeURIComponent(r.kel.name)}`}
                  aria-label={`Cetak QR batch Kel. ${r.kel.name}`}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#EDF3FF] px-3.5 text-label-sm font-bold text-primary hover:bg-primary-soft"
                >
                  <Icon name="print" size={16} /> Cetak QR
                </Link>
              ) : (
                <Badge tone="success">Selesai</Badge>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ---------- Petugas Kelurahan ---------- */
function KelurahanHome({ user }: { user: AppUser }) {
  const { snapshot, now } = useAppData();
  const mine = snapshot.packages.filter((p) => p.kelurahan === user.kelurahan);
  const incoming = mine
    .filter((p) => p.status === "KELUAR_GUDANG")
    .sort((a, b) => a.stage_entered_at - b.stage_entered_at);
  const atOffice = mine
    .filter((p) => p.status === "DI_KELURAHAN")
    .sort((a, b) => a.stage_entered_at - b.stage_entered_at);
  const verify = mine.filter((p) => p.needs_verification);
  const delivered = mine.filter((p) => p.status === "DITERIMA_WARGA");

  return (
    <div className="flex flex-col gap-5">
      <ProgressHeroCard
        bigNumber={`${formatAngka(atOffice.length)} Siap Ambil`}
        pillText={`${formatAngka(incoming.length)} Masuk`}
        pillTone={incoming.length > 0 ? "info" : "success"}
        subtitle={`Kel. ${user.kelurahan} · ${formatAngka(delivered.length)} diterima warga`}
        ratio={mine.length > 0 ? delivered.length / mine.length : 0}
        icon="apartment"
        roleLabel={ROLE_LABEL[user.role]}
      />

      <QueueBanner />

      <OverviewPodiumCard
        title="Ringkasan Tugas"
        linkHref="/petugas/scan"
        linkLabel="Scan QR"
        columns={[
          {
            rankLabel: "GUDANG",
            title: "Dari Gudang",
            value: incoming.length,
            colorClass: "bg-primary",
            icon: "local_shipping",
          },
          {
            rankLabel: "KANTOR",
            title: "Di Kelurahan",
            value: atOffice.length,
            colorClass: "bg-success",
            icon: "inventory_2",
          },
          {
            rankLabel: "CEK",
            title: "Verifikasi",
            value: verify.length,
            colorClass: "bg-warning",
            isWarning: true,
            icon: "verified",
          },
        ]}
      />

      <Link
        href="/petugas/alamat"
        className="mobile-subtle-shadow flex min-h-16 items-center gap-3 rounded-[22px] border border-border bg-surface p-3.5 transition-colors duration-100 hover:border-primary"
      >
        <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-[#EDF3FF] text-primary">
          <Icon name="edit_location" size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-title-md font-extrabold text-navy">
            Data Alamat Pengantaran
          </span>
          <span className="block text-label-sm font-normal text-muted">
            Lengkapi lokasi rumah dan patokan penerima dari Perlinsos
          </span>
        </span>
        <Icon name="chevron_right" size={22} className="shrink-0 text-muted" />
      </Link>

      <PastelPackageList
        title="Dari Gudang"
        subtitle="Scan QR saat paket tiba di kantor kelurahan."
        list={incoming}
        now={now}
        tone="primary"
        empty="Tidak ada paket dalam perjalanan dari gudang."
      />
      <PastelPackageList
        title="Siap Diambil Agen"
        subtitle="Agen memindai QR saat mengambil paket untuk diantar."
        list={atOffice}
        now={now}
        tone="success"
        empty="Semua paket sudah diambil Agen Perlinsos."
      />
      {verify.length > 0 && (
        <PastelPackageList
          title="Perlu Verifikasi Kelurahan"
          subtitle="Sudah 2 kali dijadwalkan ulang. Hubungi keluarga melalui RT/RW."
          list={verify}
          now={now}
          tone="warning"
          empty=""
        />
      )}
    </div>
  );
}

function PastelPackageList({
  title,
  subtitle,
  list,
  now,
  tone,
  empty,
}: {
  title: string;
  subtitle: string;
  list: Package[];
  now: number;
  tone: "primary" | "success" | "warning";
  empty: string;
}) {
  const bg =
    tone === "success"
      ? "bg-success-soft text-on-success-soft"
      : tone === "warning"
        ? "bg-warning-soft text-on-warning-soft"
        : "bg-[#EDF3FF] text-navy";

  return (
    <section aria-label={title} className="flex flex-col gap-2.5">
      <div>
        <h2 className="font-display text-[1.1875rem] font-extrabold text-navy">
          {title}{" "}
          <span className="text-[1rem] font-bold text-muted">({formatAngka(list.length)})</span>
        </h2>
        <p className="text-body-md text-muted">{subtitle}</p>
      </div>
      {list.length === 0 ? (
        <EmptyState icon="inventory_2" title="Tidak ada paket">
          {empty}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {list.slice(0, 30).map((p) => (
            <li key={p.id} className={`flex flex-col gap-1 rounded-[20px] p-4 ${bg}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-surface px-2.5 py-1">
                  <PackageCode code={p.id} size="sm" />
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {p.priority_reason && <PriorityBadge reason={p.priority_reason} />}
                  {isDelayed(p, now) && (
                    <DelayBadge label={formatDurasi(stageAgeMs(p, now))} />
                  )}
                </div>
              </div>
              <p className="mt-1 text-title-md font-bold">{p.recipient_masked_name}</p>
              <p className="text-label-sm font-normal text-muted">
                {p.item_type} · {formatWita(p.stage_entered_at)}
              </p>
            </li>
          ))}
          {list.length > 30 && (
            <li className="px-2 text-body-md text-muted">
              dan {formatAngka(list.length - 30)} paket lainnya
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/* ---------- Agen Perlinsos ---------- */
type AgenFilter = "semua" | "prioritas" | "diantar" | "jadwal" | "verifikasi";

function getPastelTheme(pkg: Package, reverify: boolean) {
  if (reverify) {
    return {
      cardBg: "bg-danger-soft",
      titleCls: "text-on-danger-soft",
      subCls: "text-[#7F2329]",
      icon: "warning" as IconName,
      iconCls: "text-danger-strong",
      tagText: "Verifikasi Ulang",
      tagCls: "text-danger-strong",
    };
  }
  if (pkg.priority_reason) {
    return {
      cardBg: "bg-warning-soft",
      titleCls: "text-on-warning-soft",
      subCls: "text-[#6B5218]",
      icon: "accessible" as IconName,
      iconCls: "text-on-warning-soft",
      tagText: pkg.priority_reason === "LANSIA" ? "Prioritas Lansia" : "Prioritas Disabilitas",
      tagCls: "text-on-warning-soft",
    };
  }
  if (pkg.status === "DIJADWALKAN_ULANG") {
    return {
      cardBg: "bg-[#EEF3FF]",
      titleCls: "text-navy",
      subCls: "text-muted",
      icon: "event_repeat" as IconName,
      iconCls: "text-primary",
      tagText: "Jadwal Ulang",
      tagCls: "text-primary",
    };
  }
  return {
    cardBg: "bg-success-soft",
    titleCls: "text-on-success-soft",
    subCls: "text-[#1E5E44]",
    icon: "local_shipping" as IconName,
    iconCls: "text-success",
    tagText: "Dalam Pengantaran",
    tagCls: "text-success",
  };
}

function AgenHome({ user }: { user: AppUser }) {
  const { snapshot, anomalies, locById, now } = useAppData();
  const [filter, setFilter] = useState<AgenFilter>("semua");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [showAllReverify, setShowAllReverify] = useState(false);
  const today = witaDateKey(now);

  const held = snapshot.packages.filter((p) => p.current_holder_uid === user.uid);
  const reverify = useMemo(() => {
    const openAnom = anomalies.filter((a) => a.status !== "RESOLVED");
    return held
      .filter((p) => p.status === "DITERIMA_WARGA" && p.has_anomaly)
      .map((p) => {
        const anom = openAnom.find((a) => a.affected_package_ids.includes(p.id));
        const lastFollowUp = anom?.history
          .slice()
          .reverse()
          .find((h) => h.action === "VERIFIKASI_ULANG" || h.action === "ESKALASI");
        return { pkg: p, anom, lastFollowUp };
      })
      .sort(
        (a, b) =>
          (b.lastFollowUp?.at ?? b.pkg.last_updated_at) -
          (a.lastFollowUp?.at ?? a.pkg.last_updated_at),
      );
  }, [held, anomalies]);

  const active = useMemo(
    () =>
      held
        .filter((p) => p.status === "DALAM_PENGANTARAN")
        .sort((a, b) => {
          if (a.priority_home_delivery !== b.priority_home_delivery) {
            return a.priority_home_delivery ? -1 : 1;
          }
          const da = isDelayed(a, now) ? 0 : 1;
          const db = isDelayed(b, now) ? 0 : 1;
          if (da !== db) return da - db;
          return a.stage_entered_at - b.stage_entered_at;
        }),
    [held, now],
  );

  const rescheduled = useMemo(
    () =>
      held
        .filter((p) => p.status === "DIJADWALKAN_ULANG")
        .sort((a, b) => (a.next_visit?.date ?? "").localeCompare(b.next_visit?.date ?? "")),
    [held],
  );

  const doneToday = held.filter(
    (p) =>
      p.status === "DITERIMA_WARGA" &&
      !p.has_anomaly &&
      witaDateKey(p.delivery_proof?.timestamp ?? 0) === today,
  );
  const priority = active.filter((p) => p.priority_home_delivery);

  const totalTugas = active.length + doneToday.length + reverify.length + rescheduled.length;
  const visibleReverify = showAllReverify ? reverify : reverify.slice(0, 2);
  const hiddenReverify = Math.max(0, reverify.length - visibleReverify.length);

  const filtered = useMemo(() => {
    if (filter === "prioritas") return priority;
    if (filter === "diantar") return active;
    if (filter === "jadwal") return rescheduled;
    if (filter === "verifikasi") return reverify.map((r) => r.pkg);
    return [...active, ...rescheduled];
  }, [active, filter, priority, rescheduled, reverify]);

  const featuredPkg =
    filter === "semua" || filter === "diantar" || filter === "prioritas"
      ? filtered[0]
      : undefined;
  const restPackages = featuredPkg ? filtered.slice(1) : filtered;

  return (
    <div className="flex flex-col gap-5">
      <ProgressHeroCard
        bigNumber={`${formatAngka(doneToday.length)} / ${formatAngka(totalTugas)} Paket`}
        pillText={priority.length > 0 ? `${formatAngka(priority.length)} Prioritas` : "Siap Antar"}
        pillTone={priority.length > 0 ? "warning" : "info"}
        subtitle={`Progres Hari Ini · ${formatAngka(active.length)} masih diantar`}
        ratio={totalTugas > 0 ? doneToday.length / totalTugas : 0}
        icon="local_shipping"
        roleLabel={ROLE_LABEL[user.role]}
      />

      <QueueBanner />

      <OverviewPodiumCard
        title="Ringkasan Tugas"
        linkHref="/petugas/rute"
        linkLabel="Lihat Rute"
        columns={[
          {
            rankLabel: "ANTAR",
            title: "Diantar",
            value: active.length,
            colorClass: "bg-primary",
            icon: "local_shipping",
          },
          {
            rankLabel: "SELESAI",
            title: "Selesai",
            value: doneToday.length,
            colorClass: "bg-success",
            icon: "check_circle",
          },
          {
            rankLabel: reverify.length > 0 ? "CEK ULANG" : "JADWAL",
            title: reverify.length > 0 ? "Verifikasi" : "Jadwal",
            value: reverify.length > 0 ? reverify.length : rescheduled.length,
            colorClass: reverify.length > 0 ? "bg-danger" : "bg-warning",
            isWarning: reverify.length === 0,
            icon: reverify.length > 0 ? "warning" : "event_repeat",
          },
        ]}
      />

      {/* Chip Filter Horizontal (selaras mobile) */}
      <div
        role="group"
        aria-label="Saring daftar antar"
        className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1"
      >
        {(
          [
            ["semua", "Semua", undefined],
            ["prioritas", "Prioritas", priority.length],
            ["diantar", "Diantar", active.length],
            ["jadwal", "Jadwal Ulang", rescheduled.length],
            ...(reverify.length > 0 ? [["verifikasi", "Verifikasi", reverify.length] as const] : []),
          ] as [AgenFilter, string, number | undefined][]
        ).map(([key, label, count]) => {
          const isActive = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setFilter(key)}
              className={`min-h-12 shrink-0 rounded-full border px-[18px] text-[0.875rem] transition-colors duration-100 ${
                isActive
                  ? "border-primary bg-primary font-bold text-on-primary"
                  : "mobile-subtle-shadow border-border bg-surface font-semibold text-on-surface hover:bg-[#EDF3FF]"
              }`}
            >
              {label}
              {typeof count === "number" && count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      {/* Perlu Verifikasi Ulang */}
      {(filter === "semua" || filter === "verifikasi") && reverify.length > 0 && (
        <section aria-labelledby="verifikasi-ulang" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 id="verifikasi-ulang" className="font-display text-[1.1875rem] font-extrabold text-navy">
                Perlu Verifikasi Ulang{" "}
                <span className="text-[1rem] font-bold text-muted">({formatAngka(reverify.length)})</span>
              </h2>
              <p className="text-body-md text-muted">Foto atau lokasi perlu dikirim ulang.</p>
            </div>
            {reverify.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllReverify((v) => !v)}
                aria-expanded={showAllReverify}
                className="text-body-md font-bold text-primary hover:underline"
              >
                {showAllReverify ? "Ringkas" : "Lihat semua"}
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3">
            {visibleReverify.map(({ pkg: p, anom, lastFollowUp }) => (
              <PastelFeaturedCard
                key={p.id}
                pkg={p}
                loc={locById.get(p.id)}
                now={now}
                reverify
                reverifyNote={
                  lastFollowUp?.note
                    ? `Catatan Dinsos: ${lastFollowUp.note}`
                    : p.delivery_proof?.ai_note
                      ? `Pemeriksaan foto: ${p.delivery_proof.ai_note}`
                      : anom?.rule_summary ?? "Ambil ulang foto bukti terima dengan paket jelas."
                }
              />
            ))}
          </div>

          {reverify.length > 2 && (
            <button
              type="button"
              onClick={() => setShowAllReverify((v) => !v)}
              aria-expanded={showAllReverify}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-label-lg font-bold text-navy hover:bg-[#EDF3FF]"
            >
              {showAllReverify ? "Tampilkan lebih sedikit" : `Lihat ${formatAngka(hiddenReverify)} paket lainnya`}
            </button>
          )}
        </section>
      )}

      {/* Daftar Pengantaran + Toggle Grid / List */}
      {filter !== "verifikasi" && (
        <section aria-labelledby="daftar" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 id="daftar" className="font-display text-[1.1875rem] font-extrabold text-navy">
                Daftar Pengantaran
              </h2>
              <p className="text-body-md text-muted">
                Prioritas lansia dan disabilitas otomatis di atas.
              </p>
            </div>

            <div className="mobile-subtle-shadow flex shrink-0 items-center rounded-full border border-border bg-surface p-1">
              <button
                type="button"
                aria-label="Tampilan kotak"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-100 ${
                  viewMode === "grid" ? "bg-primary text-on-primary" : "text-muted hover:text-navy"
                }`}
              >
                <GridIcon />
              </button>
              <button
                type="button"
                aria-label="Tampilan daftar"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-100 ${
                  viewMode === "list" ? "bg-primary text-on-primary" : "text-muted hover:text-navy"
                }`}
              >
                <ListIcon />
              </button>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon="inventory_2"
              title="Belum ada paket di kategori ini"
              action={
                <Link
                  href="/petugas/scan"
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-label-lg font-bold text-on-primary hover:bg-primary-strong"
                >
                  <Icon name="qr_code_scanner" size={18} /> Scan QR di kelurahan
                </Link>
              }
            >
              Scan QR paket di kantor kelurahan lewat tombol QR biru di kanan bawah untuk mengambil antaran.
            </EmptyState>
          ) : viewMode === "grid" ? (
            <div className="flex flex-col gap-3">
              {featuredPkg && (
                <PastelFeaturedCard
                  pkg={featuredPkg}
                  loc={locById.get(featuredPkg.id)}
                  now={now}
                />
              )}
              {restPackages.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  {restPackages.map((pkg) => (
                    <PastelGridCard
                      key={pkg.id}
                      pkg={pkg}
                      loc={locById.get(pkg.id)}
                      now={now}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filtered.map((pkg) => (
                <PastelFeaturedCard
                  key={pkg.id}
                  pkg={pkg}
                  loc={locById.get(pkg.id)}
                  now={now}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {doneToday.length > 0 && (
        <section aria-labelledby="selesai" className="flex flex-col gap-2.5">
          <h2 id="selesai" className="font-display text-[1.125rem] font-extrabold text-navy">
            Selesai hari ini{" "}
            <span className="text-[1rem] font-bold text-muted">({formatAngka(doneToday.length)})</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {doneToday.map((p) => (
              <li
                key={p.id}
                className="mobile-subtle-shadow flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-border bg-surface p-3.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                    <Icon name="check_circle" size={18} />
                  </span>
                  <div className="min-w-0">
                    <PackageCode code={p.id} size="sm" />
                    <p className="truncate text-body-md text-muted">{p.recipient_masked_name}</p>
                  </div>
                </div>
                <Badge tone="success" icon="check_circle">
                  {formatWita(p.delivery_proof!.timestamp)}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function PastelFeaturedCard({
  pkg,
  loc,
  now,
  reverify = false,
  reverifyNote,
}: {
  pkg: Package;
  loc?: RecipientLocation;
  now: number;
  reverify?: boolean;
  reverifyNote?: string;
}) {
  const delayed = isDelayed(pkg, now);
  const theme = getPastelTheme(pkg, reverify);

  return (
    <article className={`flex flex-col gap-3 rounded-[24px] p-4 ${theme.cardBg}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[0.75rem] font-bold ${theme.tagCls}`}>
          <Icon name={theme.icon} size={15} />
          {theme.tagText}
        </span>
        <span className="rounded-full bg-surface px-3 py-1">
          <PackageCode code={pkg.id} size="sm" />
        </span>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className={`font-display text-[1.125rem] font-extrabold leading-snug ${theme.titleCls}`}>
            {pkg.recipient_masked_name.replace(/\(RT (\d+)\)/, `(${pkg.rt_rw})`)}
          </h3>
          <p className={`mt-0.5 text-body-md font-medium ${theme.subCls}`}>
            Kel. {pkg.kelurahan} · {pkg.item_type}
          </p>
          {loc && (
            <div className={`mt-1 ${theme.subCls}`}>
              <HomeHint home={loc} compact />
            </div>
          )}
        </div>
        <span className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[18px] bg-surface ${theme.iconCls}`}>
          <Icon name={theme.icon} size={26} />
        </span>
      </div>

      {delayed && (
        <p className="inline-flex w-fit items-center gap-1.5 rounded-full bg-surface/85 px-2.5 py-1 text-[0.75rem] font-bold text-danger-strong">
          <Icon name="schedule" size={14} />
          Lebih dari 24 jam ({formatDurasi(stageAgeMs(pkg, now))})
        </p>
      )}

      {pkg.next_visit && pkg.status === "DIJADWALKAN_ULANG" && (
        <p className={`text-body-md font-semibold ${theme.titleCls}`}>
          Jadwal: {formatDateKey(pkg.next_visit.date)}, sesi {pkg.next_visit.session.toLowerCase()}
        </p>
      )}

      {reverify && reverifyNote && (
        <p className="text-body-md font-semibold text-on-danger-soft">{reverifyNote}</p>
      )}

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {loc && (
            <a
              href={navigationUrl(loc)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Navigasi ke rumah ${pkg.recipient_masked_name} di Google Maps (tab baru)`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[0.8125rem] font-bold text-navy hover:opacity-90"
            >
              <Icon name="directions" size={16} /> Peta
            </a>
          )}
          <Link
            href={`/petugas/antar/${pkg.id}`}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[0.8125rem] font-bold hover:opacity-90 ${theme.tagCls}`}
          >
            {reverify ? "Verifikasi ulang" : "Bukti terima"}
          </Link>
        </div>

        <Link
          href={`/petugas/antar/${pkg.id}`}
          aria-label={`Buka detail ${pkg.id}`}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface/80 hover:bg-surface ${theme.titleCls}`}
        >
          <ArrowRightIcon />
        </Link>
      </div>
    </article>
  );
}

function PastelGridCard({
  pkg,
  loc,
  now,
}: {
  pkg: Package;
  loc?: RecipientLocation;
  now: number;
}) {
  const delayed = isDelayed(pkg, now);
  const theme = getPastelTheme(pkg, false);

  return (
    <Link
      href={`/petugas/antar/${pkg.id}`}
      className={`flex flex-col justify-between gap-3 rounded-[22px] p-3.5 transition-transform duration-100 active:scale-[0.985] ${theme.cardBg}`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <span className="max-w-[78%] truncate rounded-full bg-surface px-2.5 py-0.5 font-mono text-[0.6875rem] font-bold text-navy">
          {pkg.id.replace("PKT-", "")}
        </span>
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface ${
            delayed ? "text-danger-strong" : theme.iconCls
          }`}
        >
          <Icon name={delayed ? "schedule" : theme.icon} size={15} />
        </span>
      </div>

      <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-[16px] bg-surface ${theme.iconCls}`}>
        <Icon name={theme.icon} size={26} />
      </div>

      <div className="min-w-0">
        <p className={`truncate font-display text-[0.9375rem] font-extrabold ${theme.titleCls}`}>
          {pkg.recipient_masked_name.replace(/\(RT (\d+)\)/, "").trim()}
        </p>
        <p className={`mt-0.5 line-clamp-2 text-[0.75rem] leading-snug ${theme.subCls}`}>
          {pkg.rt_rw} · {loc?.patokan || loc?.alamat_teks || pkg.item_type}
        </p>
      </div>

      <div className={`flex items-center justify-between gap-1 ${theme.titleCls}`}>
        <span className={`truncate rounded-full bg-surface px-2.5 py-0.5 text-[0.6875rem] font-bold ${theme.tagCls}`}>
          {pkg.priority_reason
            ? pkg.priority_reason === "LANSIA"
              ? "Lansia"
              : "Disabilitas"
            : pkg.status === "DIJADWALKAN_ULANG"
              ? "Jadwal"
              : "Antar"}
        </span>
        <ArrowRightIcon />
      </div>
    </Link>
  );
}
