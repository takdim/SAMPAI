"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp, useAppData } from "@/lib/app-context";
import { useLocation } from "@/lib/use-location";
import { formatDateKey, formatWita, witaDateKey } from "@/lib/domain/format";
import { distanceM } from "@/lib/domain/geo";
import { formatJarak, navigationUrl, nearestNeighborOrder, routeLengthM } from "@/lib/domain/location";
import { buildRecipientContact } from "@/lib/domain/contact";
import { kelurahanByName } from "@/lib/seed/kelurahan";
import type { GeoPoint, Package, RecipientLocation } from "@/lib/domain/types";
import { Button, ButtonLink, IconButton } from "@/components/ui/Button";
import { Badge, PackageCode, PriorityBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";
import { HomeHint } from "@/components/HomeHint";
import type { RouteStop } from "@/components/location/RouteMap";

const RouteMap = dynamic(() => import("@/components/location/RouteMap").then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <div className="flex h-[280px] items-center justify-center rounded-lg border border-border bg-primary-soft text-body-md text-muted">Memuat peta…</div>,
});

type Stop = { pkg: Package; loc: RecipientLocation; done: boolean };

export default function RutePage() {
  const { user, load, loadError } = useAppData();
  if (!user) return null;
  if (load === "error") return <ErrorState title="Data paket gagal dimuat">{loadError} Periksa koneksi lalu muat ulang halaman.</ErrorState>;
  if (load !== "ready") return <LoadingState what="rute antar" />;
  if (user.role !== "agen_perlinsos") {
    return (
      <EmptyState icon="route" title="Rute antar khusus Agen Perlinsos" action={<ButtonLink href="/petugas" variant="secondary" icon="list_alt">Kembali ke tugas</ButtonLink>}>
        Lokasi rumah penerima hanya terlihat oleh petugas yang sedang mengantar paketnya.
      </EmptyState>
    );
  }
  return <Rute />;
}

function Rute() {
  const { user, snapshot, locById, now, logAccess } = useAppData();
  const { mode, status } = useApp();
  const uid = user!.uid;
  const today = witaDateKey(now);
  const kel = kelurahanByName(user!.kelurahan ?? "");

  // Titik hari ini: yang harus diantar (termasuk jadwal ulang yang jatuh hari ini) dan yang sudah diterima hari ini.
  const { stops, nanti, tanpaLokasi } = useMemo(() => {
    const held = snapshot.packages.filter((p) => p.current_holder_uid === uid);
    const st: Stop[] = [];
    const later: Package[] = [];
    let missing = 0;
    for (const p of held) {
      const reverify = p.status === "DITERIMA_WARGA" && p.has_anomaly;
      const due = reverify || p.status === "DALAM_PENGANTARAN" || (p.status === "DIJADWALKAN_ULANG" && !!p.next_visit && p.next_visit.date <= today);
      const done = !reverify && p.status === "DITERIMA_WARGA" && witaDateKey(p.delivery_proof?.timestamp ?? 0) === today;
      if (p.status === "DIJADWALKAN_ULANG" && !due) later.push(p);
      if (!due && !done) continue;
      const loc = locById.get(p.id);
      if (!loc) {
        missing++;
        continue;
      }
      st.push({ pkg: p, loc, done });
    }
    return { stops: st, nanti: later, tanpaLokasi: missing };
  }, [snapshot.packages, locById, uid, today]);

  // Posisi petugas hanya diambil selama halaman ini terbuka (sekali, bisa diperbarui manual).
  const me = useLocation(kel?.office ?? null, mode === "server" && !status?.quick_login);
  const start = useMemo<GeoPoint | null>(() => (me.point ? { lat: me.point.lat, lng: me.point.lng } : null), [me.point]);

  // Urutan kunjungan disimpan per petugas per hari (hanya kode paket) agar urutan manual tetap ada saat halaman dibuka ulang.
  const storeKey = `sampai:rute:${uid}:${today}`;
  const [order, setOrder] = useState<string[] | null>(null);
  const [announce, setAnnounce] = useState("");

  const autoOrder = (from: GeoPoint, list: Stop[]) => {
    const done = list.filter((s) => s.done).map((s) => s.pkg.id);
    const pending = nearestNeighborOrder(from, list.filter((s) => !s.done).map((s) => ({ id: s.pkg.id, lat: s.loc.lat, lng: s.loc.lng })));
    return [...done, ...pending];
  };

  useEffect(() => {
    // Data bisa kosong sesaat saat sinkron awal: jangan timpa urutan tersimpan dengan daftar kosong.
    if (!start || stops.length === 0) return;
    const ids = new Set(stops.map((s) => s.pkg.id));
    setOrder((prev) => {
      let base = prev;
      if (!base) {
        try {
          const saved = JSON.parse(localStorage.getItem(storeKey) ?? "null");
          if (Array.isArray(saved)) base = saved.filter((x): x is string => typeof x === "string");
        } catch {
          base = null;
        }
      }
      if (!base || base.length === 0) return autoOrder(start, stops);
      // Pertahankan urutan lama; paket baru disisipkan di akhir menurut jarak.
      const kept = base.filter((id) => ids.has(id));
      const fresh = stops.filter((s) => !kept.includes(s.pkg.id));
      if (!fresh.length && kept.length === base.length) return base;
      const lastId = kept[kept.length - 1];
      const last = stops.find((s) => s.pkg.id === lastId)?.loc ?? start;
      return [...kept, ...nearestNeighborOrder(last, fresh.map((s) => ({ id: s.pkg.id, lat: s.loc.lat, lng: s.loc.lng })))];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, start?.lat, start?.lng]);

  useEffect(() => {
    if (order) localStorage.setItem(storeKey, JSON.stringify(order));
  }, [order, storeKey]);

  // Catat akses lokasi sekali per kunjungan halaman.
  const logged = useRef(false);
  useEffect(() => {
    if (logged.current || stops.length === 0) return;
    logged.current = true;
    logAccess("LIHAT_LOKASI_PENERIMA", `Rute antar · ${stops.length} titik`);
  }, [stops.length, logAccess]);

  const byId = useMemo(() => new Map(stops.map((s) => [s.pkg.id, s])), [stops]);
  const ordered = useMemo(() => (order ?? stops.map((s) => s.pkg.id)).map((id) => byId.get(id)).filter((s): s is Stop => !!s), [order, stops, byId]);
  const pending = useMemo(() => ordered.filter((s) => !s.done), [ordered]);
  const sisaM = routeLengthM(start, pending.map((s) => s.loc));


  const mapStops = useMemo<RouteStop[]>(() => ordered.map((s, i) => ({
    id: s.pkg.id,
    n: i + 1,
    done: s.done,
    lat: s.loc.lat,
    lng: s.loc.lng,
    label: `${i + 1}. ${s.pkg.recipient_masked_name}, ${s.loc.patokan || s.loc.alamat_teks}${s.done ? " (sudah diterima)" : ""}`,
  })), [ordered]);

  const move = (id: string, dir: -1 | 1) => {
    const list = ordered.map((s) => s.pkg.id);
    const i = list.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setOrder(list);
    setAnnounce(`${id} dipindah ke urutan ${j + 1} dari ${list.length}.`);
    refocus.current = { id, dir };
  };

  // Setelah urutan berubah: tombol di ujung daftar menjadi nonaktif, jadi fokus dipindah ke arah sebaliknya.
  const refocus = useRef<{ id: string; dir: -1 | 1 } | null>(null);
  useEffect(() => {
    const r = refocus.current;
    if (!r) return;
    refocus.current = null;
    const same = document.getElementById(`rute-${r.id}-${r.dir < 0 ? "naik" : "turun"}`) as HTMLButtonElement | null;
    const other = document.getElementById(`rute-${r.id}-${r.dir < 0 ? "turun" : "naik"}`) as HTMLButtonElement | null;
    (same && !same.disabled ? same : other)?.focus();
  }, [ordered]);

  const reset = () => {
    if (!start) return;
    setOrder(autoOrder(start, stops));
    setAnnounce("Urutan diatur ulang otomatis dari titik terdekat.");
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="judul" className="rounded-lg border border-border bg-surface p-4">
        <h1 id="judul" className="text-headline-md">Antaran hari ini</h1>
        <p className="mt-1 text-body-md text-muted">
          {pending.length} titik belum diantar · {ordered.length - pending.length} selesai
          {pending.length > 0 && start && (
            <> · sisa ± {formatJarak(sisaM)} (jarak lurus)</>
          )}
        </p>
      </section>

      <p aria-live="polite" className="sr-only">{announce}</p>

      <section aria-label="Posisi Anda" className="flex flex-wrap items-center gap-2 text-body-md">
        <Icon name="near_me" size={20} className="text-primary" />
        {me.state === "mencari" && <span>Mencari posisi Anda…</span>}
        {me.state === "siap" && (
          <span>
            {me.source === "simulasi" ? "Posisi simulasi: kantor Kel. " + (kel?.name ?? "") : `Posisi GPS${me.point?.accuracy_m ? ` (± ${me.point.accuracy_m} m)` : ""}`}
          </span>
        )}
        {me.state === "gagal" && <span className="text-danger-strong">{me.error}</span>}
        <Button variant="ghost" icon="my_location" onClick={me.retry}>Perbarui posisi</Button>
        {me.source === "perangkat" ? (
          <Button variant="ghost" onClick={() => me.setSource("simulasi")}>Pakai posisi simulasi</Button>
        ) : (
          <Button variant="ghost" onClick={() => me.setSource("perangkat")}>Pakai GPS perangkat</Button>
        )}
      </section>

      {ordered.length > 0 && (
        <RouteMap
          start={start}
          stops={mapStops}
          label={`Peta rute antar: ${ordered.length} titik bernomor sesuai daftar di bawah. Daftar di bawah peta berisi informasi yang sama.`}
          className="h-[280px]"
        />
      )}

      <section aria-labelledby="urutan">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="urutan" className="text-title-md">Urutan kunjungan</h2>
          {pending.length > 1 && (
            <Button variant="secondary" icon="near_me" onClick={reset} disabled={!start}>
              Urutkan terdekat
            </Button>
          )}
        </div>
        <p className="text-body-md text-muted">Diurutkan dari titik terdekat. Ubah urutan dengan tombol panah naik/turun.</p>

        {ordered.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon="task_alt" title="Tidak ada antaran hari ini" action={<ButtonLink href="/petugas/scan" variant="secondary" icon="qr_code_scanner">Scan paket di kantor kelurahan</ButtonLink>}>
              Paket yang Anda ambil di kantor kelurahan akan muncul di rute ini.
            </EmptyState>
          </div>
        ) : (
          <ol className="mt-3 flex flex-col gap-3">
            {ordered.map((s, i) => {
              const prev = i === 0 ? start : ordered[i - 1].loc;
              const jarak = prev ? distanceM(prev, s.loc) : null;
              return (
                <li
                  key={s.pkg.id}
                  aria-label={`Titik ${i + 1}: ${s.pkg.recipient_masked_name}${s.done ? ", sudah diterima" : ""}`}
                  className={`rounded-lg border p-4 ${s.done ? "border-success bg-success-soft" : "border-border bg-surface"}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-title-md text-white ${s.done ? "bg-success" : "bg-primary-strong"}`}
                    >
                      {s.done ? <Icon name="check" size={20} /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-label-lg">{s.pkg.recipient_masked_name}</span>
                        <PackageCode code={s.pkg.id} size="sm" />
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {s.done ? (
                          <Badge tone="success" icon="check_circle">Diterima {s.pkg.delivery_proof ? formatWita(s.pkg.delivery_proof.timestamp) : ""}</Badge>
                        ) : s.pkg.status === "DITERIMA_WARGA" ? (
                          <Badge tone="warning" icon="warning">Perlu verifikasi ulang</Badge>
                        ) : s.pkg.status === "DIJADWALKAN_ULANG" && s.pkg.next_visit ? (
                          <Badge tone="warning" icon="event_repeat">Dijadwalkan ulang · {formatDateKey(s.pkg.next_visit.date)} · {s.pkg.next_visit.session.toLowerCase()}</Badge>
                        ) : (
                          <Badge tone="info" icon="local_shipping">Dalam pengantaran</Badge>
                        )}
                        {s.pkg.priority_home_delivery && s.pkg.priority_reason && <PriorityBadge reason={s.pkg.priority_reason} />}
                      </div>
                      <div className="mt-2">
                        <HomeHint home={s.loc} compact />
                      </div>
                      {jarak !== null && !s.done && <p className="mt-1 text-label-sm text-muted">± {formatJarak(jarak)} dari {i === 0 ? "posisi Anda" : `titik ${i}`} (garis lurus)</p>}
                    </div>
                  </div>

                  {!s.done && (() => {
                    const contact = buildRecipientContact(s.pkg, user?.name);
                    return (
                      <div className="mt-3 flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={navigationUrl(s.loc)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border-strong bg-surface px-4 text-label-lg hover:bg-primary-soft"
                            aria-label={`Navigasi ke titik ${i + 1}, ${s.pkg.recipient_masked_name}, buka Google Maps di tab baru`}
                          >
                            <Icon name="directions" size={20} /> Navigasi
                          </a>
                          <Link
                            href={`/petugas/antar/${encodeURIComponent(s.pkg.id)}`}
                            className="inline-flex min-h-12 items-center gap-2 rounded-md bg-primary px-4 text-label-lg text-on-primary hover:bg-primary-strong"
                          >
                            <Icon name="photo_camera" size={20} /> {s.pkg.status === "DITERIMA_WARGA" ? "Verifikasi ulang" : "Antar & bukti"}
                          </Link>
                          <span className="ml-auto flex gap-1">
                            <IconButton id={`rute-${s.pkg.id}-naik`} icon="arrow_upward" label={`Naikkan ${s.pkg.id} ke urutan ${i}`} onClick={() => move(s.pkg.id, -1)} disabled={i === 0} />
                            <IconButton id={`rute-${s.pkg.id}-turun`} icon="arrow_downward" label={`Turunkan ${s.pkg.id} ke urutan ${i + 2}`} onClick={() => move(s.pkg.id, 1)} disabled={i === ordered.length - 1} />
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={contact.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-12 items-center gap-2 rounded-md border border-success bg-success-soft px-3 text-label-lg text-on-success-soft hover:opacity-90"
                            aria-label={`Kirim pesan WhatsApp ke penerima ${s.pkg.recipient_masked_name} (${contact.displayPhone}, kontak simulasi)`}
                          >
                            <Icon name="chat" size={18} /> WhatsApp ({contact.displayPhone})
                          </a>
                          <a
                            href={contact.smsUrl}
                            className="inline-flex min-h-12 items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-label-lg hover:bg-primary-soft"
                            aria-label={`Kirim SMS ke penerima ${s.pkg.recipient_masked_name} (${contact.displayPhone}, kontak simulasi)`}
                          >
                            <Icon name="send" size={18} /> SMS
                          </a>
                          <span className="text-label-sm text-muted">kontak simulasi</span>
                        </div>
                      </div>
                    );
                  })()}
                </li>
              );
            })}
          </ol>
        )}
        {tanpaLokasi > 0 && <p className="mt-2 text-body-md text-muted">{tanpaLokasi} paket belum punya lokasi rumah. Hubungi Dinsos untuk melengkapi.</p>}
      </section>

      {nanti.length > 0 && (
        <section aria-labelledby="nanti">
          <h2 id="nanti" className="text-title-md">Dijadwalkan ulang (bukan hari ini)</h2>
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-surface">
            {nanti.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                <PackageCode code={p.id} />
                <span className="text-body-md">{p.recipient_masked_name}</span>
                <Badge tone="warning" icon="event_repeat">{p.next_visit ? `${formatDateKey(p.next_visit.date)} · ${p.next_visit.session.toLowerCase()}` : "Dijadwalkan ulang"}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
