"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp, useAppData } from "@/lib/app-context";
import { isSimulatedOffline, setSimulatedOffline, type QueueItem } from "@/lib/offline/queue";
import { formatTanggal, formatWita } from "@/lib/domain/format";
import { ROLE_LABEL, STAGE_LABEL, STATUS_LABEL } from "@/lib/domain/status";
import { Button } from "@/components/ui/Button";
import { Badge, PackageCode } from "@/components/ui/Badge";
import { EmptyState, LoadingState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";

const KIND_LABEL: Record<QueueItem["kind"], string> = {
  handover: "Serah terima",
  deliver: "Bukti terima",
  reschedule: "Jadwal ulang",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function RiwayatPage() {
  const { logout } = useApp();
  const router = useRouter();
  const { user, snapshot, anomalies, load, queue, online, syncNow, dropQueued } = useAppData();
  const [sim, setSim] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => setSim(isSimulatedOffline()), []);

  const mine = queue.filter((q) => q.actor_uid === user?.uid);
  const logs = snapshot.logs.filter((l) => l.actor_uid === user?.uid).slice().reverse().slice(0, 60);

  return (
    <div className="flex flex-col gap-5">
      {/* Kartu Profil Petugas (selaras tab Profil di aplikasi mobile) */}
      {user && (
        <section className="mobile-card-shadow flex flex-col gap-4 rounded-[28px] border border-border bg-surface p-5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-navy font-display text-[1.125rem] font-extrabold text-on-navy">
              {getInitials(user.name)}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-[1.125rem] font-extrabold leading-snug text-navy">
                {user.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <Badge tone="info">{ROLE_LABEL[user.role]}</Badge>
                {user.kelurahan && <Badge tone="neutral">Kel. {user.kelurahan}</Badge>}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border pt-3.5">
            <span className="font-mono text-mono-sm text-muted">ID akun: {user.uid}</span>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/petugas/login");
              }}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-danger-soft px-3.5 text-label-sm font-bold text-on-danger-soft hover:opacity-90"
            >
              <Icon name="logout" size={16} /> Keluar
            </button>
          </div>
        </section>
      )}

      {/* Antrean & Sinkronisasi */}
      <section aria-labelledby="antrean" className="mobile-card-shadow flex flex-col gap-3 rounded-[28px] border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="antrean" className="font-display text-[1.0625rem] font-extrabold text-navy">
            Menunggu sinkron ({mine.length})
          </h2>
          <Badge tone={online ? "success" : "warning"} icon={online ? "cloud_done" : "cloud_off"}>
            {online ? "Online" : "Offline"}
          </Badge>
        </div>
        {mine.length === 0 ? (
          <p className="text-body-md text-muted">
            Semua catatan sudah terkirim ke server. Saat sinyal terputus, catatan baru disimpan di sini dulu.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {mine.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
                <PackageCode code={q.package_id} />
                <span className="text-body-md font-medium">{KIND_LABEL[q.kind]}</span>
                <span className="font-mono text-mono-sm text-muted">{formatWita(q.created_at)}</span>
                {q.state === "GAGAL" ? (
                  <>
                    <Badge tone="danger" icon="error">Gagal</Badge>
                    <p className="w-full text-body-md text-danger-strong">{q.error}</p>
                    <Button variant="ghost" onClick={() => dropQueued(q.id)} icon="close">
                      Hapus dari antrean
                    </Button>
                  </>
                ) : (
                  <Badge tone="warning" icon="pending">Menunggu sinkron</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
        <Button
          icon="sync"
          disabled={!online || mine.length === 0 || syncing}
          className="!rounded-[16px]"
          onClick={async () => {
            setSyncing(true);
            const r = await syncNow();
            setSyncing(false);
            setSyncMsg(
              r.sent + r.failed === 0
                ? "Tidak ada yang perlu dikirim."
                : `${r.sent} catatan terkirim${r.failed ? `, ${r.failed} gagal (lihat alasannya di atas)` : ""}.`,
            );
          }}
        >
          {syncing ? "Menyinkronkan…" : "Sinkronkan sekarang"}
        </Button>
        {!online && (
          <p className="text-body-md text-muted">Tombol aktif saat perangkat kembali online.</p>
        )}
        {syncMsg && (
          <p role="status" className="rounded-[12px] bg-success-soft px-3 py-2 text-body-md font-semibold text-on-success-soft">
            {syncMsg}
          </p>
        )}

        <div className="mt-1 border-t border-border pt-3.5">
          <label className="flex min-h-12 items-center gap-3">
            <input
              type="checkbox"
              role="switch"
              aria-checked={sim}
              checked={sim}
              onChange={(e) => {
                setSim(e.target.checked);
                setSimulatedOffline(e.target.checked);
                setSyncMsg(null);
              }}
              className="h-6 w-6 accent-[#1e5bef]"
            />
            <span>
              <span className="block text-label-lg font-bold text-navy">Simulasikan sinyal terputus</span>
              <span className="block text-label-sm font-normal text-muted">
                Untuk uji antrean offline tanpa mematikan jaringan.
              </span>
            </span>
          </label>
        </div>
      </section>

      {/* Riwayat Serah Terima */}
      <section aria-labelledby="riwayat" className="flex flex-col gap-3">
        <h2 id="riwayat" className="px-1 font-display text-[1.125rem] font-extrabold text-navy">
          Serah terima terakhir Anda
        </h2>
        {load !== "ready" ? (
          <LoadingState what="riwayat" />
        ) : logs.length === 0 ? (
          <EmptyState icon="history" title="Belum ada serah terima">
            Catatan muncul di sini setelah Anda memindai paket.
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {logs.map((l) => {
              const anom =
                l.status_after === "DITERIMA_WARGA"
                  ? anomalies.find(
                      (a) => a.status !== "RESOLVED" && a.affected_package_ids.includes(l.package_id),
                    )
                  : undefined;
              const followUp = anom?.history
                .slice()
                .reverse()
                .find((h) => h.action === "VERIFIKASI_ULANG" || h.action === "ESKALASI");
              return (
                <li
                  key={l.id}
                  className="mobile-subtle-shadow flex flex-col gap-1 rounded-[20px] border border-border bg-surface p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#EDF3FF] px-2.5 py-0.5">
                      <PackageCode code={l.package_id} size="sm" />
                    </span>
                    <span className="text-label-lg font-bold text-navy">
                      {STATUS_LABEL[l.status_after]}
                    </span>
                    {anom && (
                      <Badge tone="danger" icon="warning">
                        {anom.status === "ESCALATED"
                          ? "Audit lapangan"
                          : anom.status === "INVESTIGATING"
                            ? "Verifikasi ulang"
                            : "Foto meragukan"}
                      </Badge>
                    )}
                  </div>
                  <p className="flex items-center gap-1 text-body-md text-muted">
                    <Icon name="swap_horiz" size={16} /> {STAGE_LABEL[l.from_stage]} ke{" "}
                    {STAGE_LABEL[l.to_stage]}
                    {l.note ? ` · ${l.note}` : ""}
                  </p>
                  {followUp?.note && (
                    <p className="text-body-md font-semibold text-danger-strong">
                      Catatan Dinsos: {followUp.note}
                    </p>
                  )}
                  <p className="font-mono text-mono-sm text-muted">
                    {formatTanggal(l.timestamp)} · {formatWita(l.timestamp)}
                    {l.lat !== null ? ` · ${l.lat.toFixed(4)}, ${l.lng!.toFixed(4)}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
