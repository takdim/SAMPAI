"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/lib/app-context";
import { STATUS_LABEL, STATUS_WARGA } from "@/lib/domain/status";
import { formatDateKey, formatWaktuLengkap } from "@/lib/domain/format";
import { normalizePackageCode, normalizeTicketCode } from "@/lib/domain/codes";
import { DISPUTE_CATEGORY_LABEL } from "@/lib/domain/mutations";
import { publicTrail } from "@/lib/trail";
import { useSederhana } from "@/lib/use-sederhana";
import { DEMO_PACKAGE_ID } from "@/lib/seed/generate";
import { KELURAHAN } from "@/lib/seed/kelurahan";
import type { PublicQuery } from "@/lib/data/source";
import type { DisputeStatus, PublicDispute, PublicStatus } from "@/lib/domain/types";
import { CustodyTrail } from "@/components/CustodyTrail";
import { SpeakButton } from "@/components/SpeakButton";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { QrScanPanel } from "@/components/QrScanPanel";
import { Icon } from "@/components/ui/Icon";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";

export default function CekStatusPage() {
  return (
    <Suspense fallback={<LoadingState what="halaman" />}>
      <CekStatus />
    </Suspense>
  );
}

type State = { kind: "idle" } | { kind: "loading" } | { kind: "error"; text: string } | { kind: "done"; results: PublicStatus[] };

function CekStatus() {
  const { publicLookup, mode, source } = useApp();
  const params = useSearchParams();
  const initialKode = params.get("kode") ?? params.get("tiket") ?? "";
  const [tab, setTab] = useState<"kode" | "scan" | "4digit">("kode");
  const [code, setCode] = useState(initialKode);
  const [kelurahanList, setKelurahanList] = useState<{ id: string; name: string; kecamatan: string }[]>(
    () => KELURAHAN.map(({ id, name, kecamatan }) => ({ id, name, kecamatan })),
  );
  const [kelurahan, setKelurahan] = useState(KELURAHAN[0]?.name ?? "");
  const [last4, setLast4] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [sederhana] = useSederhana();

  useEffect(() => {
    if (mode !== "server") return;
    let active = true;
    fetch("/api/kelurahan", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { kelurahan?: { id: string; name: string; kecamatan: string }[] } | null) => {
        if (!active || !data?.kelurahan?.length) return;
        setKelurahanList(data.kelurahan);
        setKelurahan((prev) =>
          data.kelurahan!.some((k) => k.name === prev) ? prev : data.kelurahan![0].name,
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [mode]);

  const run = useCallback(async (q: PublicQuery) => {
    setState({ kind: "loading" });
    try {
      setState({ kind: "done", results: await publicLookup(q) });
    } catch (e) {
      setState({ kind: "error", text: (e as Error).message });
    }
  }, [publicLookup]);

  useEffect(() => {
    if (!source) return;
    const c = normalizePackageCode(initialKode) ?? normalizeTicketCode(initialKode);
    if (!c) return;
    let active = true;
    setTab("kode");
    setCode(c);
    setErr(null);
    setState({ kind: "loading" });
    void publicLookup({ code: c })
      .then((results) => {
        if (active) setState({ kind: "done", results });
      })
      .catch((e) => {
        if (active) setState({ kind: "error", text: (e as Error).message });
      });
    return () => {
      active = false;
    };
  }, [initialKode, source, publicLookup]);

  return (
    <div className="flex flex-col gap-4">
      <section aria-label="Formulir cek status" className="mobile-subtle-shadow flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-5">
        <div>
          <h1 className="font-display text-[1.125rem] font-extrabold text-navy">Lacak bantuan Anda</h1>
          <p className="mt-0.5 text-body-md text-muted">Cek status paket bansos tanpa membuka NIK.</p>
        </div>

        <div role="tablist" aria-label="Cara mengecek" className="grid grid-cols-2 gap-2">
          {([["kode", "Kode / tiket"], ["4digit", "Lupa kode?"]] as const).map(([v, l]) => {
            const active = tab === v || (v === "kode" && tab === "scan");
            return (
              <button
                key={v}
                id={`tab-${v}`}
                role="tab"
                type="button"
                aria-selected={tab === v}
                aria-controls={`panel-${v}`}
                onClick={() => { setTab(v); setErr(null); }}
                className={`min-h-12 rounded-[14px] border px-3 text-label-lg font-bold transition-colors duration-100 ${
                  active
                    ? "border-navy bg-navy text-on-navy"
                    : "border-border-strong bg-surface text-on-surface hover:bg-[#EDF3FF]"
                }`}
              >
                {l}
              </button>
            );
          })}
        </div>

        {tab === "kode" ? (
          <div id="panel-kode" role="tabpanel" aria-labelledby="tab-kode">
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const c = normalizePackageCode(code) ?? normalizeTicketCode(code);
                if (!c) return setErr("Masukkan kode paket (contoh: PKT-7F3K-21) atau nomor tiket sanggah (contoh: SGH-AB12CD).");
                setErr(null);
                void run({ code: c });
              }}
            >
              <p className="text-body-md text-muted">
                Pindai kode QR pada stiker paket atau ketik kode paket / nomor tiket sanggah.
              </p>
              <Field label="Kode paket atau tiket sanggah" hint={`Contoh: ${DEMO_PACKAGE_ID}.`} error={err}>
                {(p) => (
                  <TextInput
                    {...p}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Contoh: PKT-7F3K-21"
                    autoCapitalize="characters"
                    autoComplete="off"
                    className={`!rounded-[14px] font-mono uppercase placeholder:normal-case ${sederhana ? "min-h-14 text-mono-lg" : "text-mono-md"}`}
                  />
                )}
              </Field>
              <div className="flex gap-2">
                <Button type="submit" size="md" icon="search" disabled={state.kind === "loading"} className="flex-1 !rounded-[14px]">
                  {state.kind === "loading" ? "Memeriksa…" : "Cek status"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  icon="qr_code_scanner"
                  onClick={() => { setTab("scan"); setErr(null); }}
                  className="!rounded-[14px] !border-border !bg-[#EDF3FF] !text-primary hover:!bg-primary-soft"
                >
                  Scan QR
                </Button>
              </div>
            </form>
          </div>
        ) : tab === "scan" ? (
          <div id="panel-scan" role="tabpanel" className="flex flex-col gap-3">
            <QrScanPanel
              prompt="Arahkan kamera ke QR pada stiker paket atau kartu bansos."
              fallback="Kembali ke mode ketik kode."
              onCode={(c) => {
                setCode(c);
                setErr(null);
                setTab("kode");
                void run({ code: c });
              }}
            />
            <Button
              type="button"
              variant="secondary"
              icon="arrow_back"
              onClick={() => setTab("kode")}
              className="!rounded-[14px] !border-border !bg-[#EDF3FF] !text-primary hover:!bg-primary-soft"
            >
              Ketik kode manual
            </Button>
          </div>
        ) : (
          <div id="panel-4digit" role="tabpanel" aria-labelledby="tab-4digit">
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const digits = last4.replace(/\D/g, "");
                if (digits.length !== 4) return setErr("Masukkan tepat 4 angka kunci cek status Anda.");
                setErr(null);
                void run({ last4: digits, kelurahan });
              }}
            >
              <p className="text-body-md text-muted">
                Masukkan kelurahan penerima dan 4 angka kunci cek status yang diberikan kelurahan (bukan NIK).
              </p>
              <Field label="Kelurahan penerima">
                {(p) => (
                  <Select {...p} value={kelurahan} onChange={(e) => setKelurahan(e.target.value)} className="!rounded-[14px]">
                    {kelurahanList.map((k) => <option key={k.id} value={k.name}>Kel. {k.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="4 angka kunci" hint="Bukan NIK." error={err}>
                {(p) => (
                  <TextInput
                    {...p}
                    value={last4}
                    onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="4 angka kunci (contoh: 1234)"
                    className={`!rounded-[14px] font-mono ${sederhana ? "min-h-14 text-mono-lg" : "text-mono-lg"}`}
                  />
                )}
              </Field>
              <Button type="submit" size="md" icon="search" disabled={state.kind === "loading"} className="!rounded-[14px]">
                {state.kind === "loading" ? "Memeriksa…" : "Cek status"}
              </Button>
            </form>
          </div>
        )}

        <p className="flex items-center gap-2 border-t border-border pt-3 text-label-sm font-normal text-muted">
          <Icon name="shield" size={16} className="shrink-0 text-primary" /> NIK lengkap dan alamat tidak pernah ditampilkan (UU PDP).
        </p>
      </section>

      <div aria-live="polite" className="flex flex-col gap-4">
        {state.kind === "loading" && <LoadingState what="status paket" />}
        {state.kind === "error" && (
          <ErrorState title="Status belum bisa dicek" action={<Button variant="secondary" onClick={() => setState({ kind: "idle" })} className="!rounded-[14px]">Coba lagi</Button>}>
            {state.text} {mode === "server" ? "Bila berulang, hubungi kantor kelurahan." : ""}
          </ErrorState>
        )}
        {state.kind === "done" && state.results.length === 0 && (
          <EmptyState icon="search" title="Paket tidak ditemukan">
            Periksa lagi kode paket pada stiker QR atau kartu. Bila Anda terdaftar sebagai penerima tetapi tidak menemukan paket, tanyakan ke kantor kelurahan atau gunakan asisten.
          </EmptyState>
        )}
        {state.kind === "done" && state.results.map((s) => <Result key={s.id} s={s} simple={sederhana} onRefresh={() => run({ code: s.id })} />)}
      </div>
    </div>
  );
}

const DISPUTE_STATUS_UI: Record<DisputeStatus, { label: string; tone: "info" | "warning" | "success"; icon: "report" | "schedule" | "check_circle" }> = {
  BARU: { label: "Baru", tone: "info", icon: "report" },
  DIPROSES: { label: "Diproses", tone: "warning", icon: "schedule" },
  SELESAI: { label: "Selesai", tone: "success", icon: "check_circle" },
};

function Result({ s, simple, onRefresh }: { s: PublicStatus; simple: boolean; onRefresh: () => Promise<void> }) {
  const last = s.timeline[s.timeline.length - 1];
  const done = s.status === "DITERIMA_WARGA";
  const latestDispute = s.disputes[0];
  const disputeSpeech = latestDispute
    ? ` Laporan sanggah ${latestDispute.id.split("").join(" ")} berstatus ${DISPUTE_STATUS_UI[latestDispute.status].label}.${
        latestDispute.response_note ? ` Tanggapan Dinas Sosial: ${latestDispute.response_note}` : ""
      }`
    : "";
  const speech = `Paket ${s.id.split("").join(" ")}. Status: ${STATUS_LABEL[s.status]}. ${STATUS_WARGA[s.status]}${
    s.next_visit ? ` Kunjungan berikutnya ${formatDateKey(s.next_visit.date)}, sesi ${s.next_visit.session.toLowerCase()}.` : ""
  }${disputeSpeech}`;

  return (
    <article aria-labelledby={`hasil-${s.id}`} className="mobile-subtle-shadow flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span id={`hasil-${s.id}`} className="font-mono text-[1rem] font-extrabold text-navy">
          {s.id}
        </span>
        <StatusBadge status={s.status} />
      </div>

      <div className={`flex items-start gap-3 rounded-[14px] p-3.5 ${
        done
          ? "bg-success-soft text-on-success-soft"
          : s.status === "DIJADWALKAN_ULANG"
            ? "bg-warning-soft text-on-warning-soft"
            : "bg-[#EDF3FF] text-on-primary-soft"
      }`}>
        <Icon name={done ? "check_circle" : s.status === "DIJADWALKAN_ULANG" ? "event_repeat" : "local_shipping"} size={simple ? 32 : 24} className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className={simple ? "font-display text-headline-md" : "text-title-md font-bold"}>
            {s.recipient_masked_name.replace(")", `, Kel. ${s.kelurahan})`)}
          </p>
          <p className="mt-0.5 text-body-md">{STATUS_WARGA[s.status]}</p>
          {s.next_visit && (
            <p className="mt-1 text-body-md font-bold">
              Kunjungan berikutnya: {formatDateKey(s.next_visit.date)}, sesi {s.next_visit.session.toLowerCase()}.
            </p>
          )}
          {last && (
            <p className="mt-1 font-mono text-mono-sm opacity-85">
              Pembaruan {formatWaktuLengkap(last.timestamp)}
            </p>
          )}
        </div>
      </div>

      {!simple && (
        <dl className="grid grid-cols-2 gap-3 rounded-[14px] bg-[#F8FAFF] p-3.5 text-body-md">
          <div>
            <dt className="text-label-sm text-muted">Isi paket</dt>
            <dd className="mt-0.5 font-semibold text-on-surface">{s.item_type}</dd>
          </div>
          <div>
            <dt className="text-label-sm text-muted">Periode &amp; layanan</dt>
            <dd className="mt-0.5 font-semibold text-on-surface">
              {s.period} · {s.priority_home_delivery ? "Prioritas rumah" : "Antar petugas"}
            </dd>
          </div>
        </dl>
      )}

      {s.priority_home_delivery && (
        <p className="flex items-center gap-2 rounded-[14px] bg-warning-soft px-3.5 py-2.5 text-body-md font-semibold text-on-warning-soft">
          <Icon name="home" size={18} className="shrink-0" /> Tidak perlu antre di kelurahan. Petugas mengantar langsung ke rumah.
        </p>
      )}

      <SpeakButton
        text={speech}
        label="Bacakan status"
        className={`w-full justify-center !rounded-[14px] !border-border !bg-[#EDF3FF] font-bold !text-primary hover:!bg-primary-soft ${simple ? "min-h-14 text-title-md" : ""}`}
      />

      {simple ? (
        <details className="rounded-[14px] border border-border p-3.5">
          <summary className="min-h-10 content-center text-label-lg font-bold text-navy">Jejak perjalanan paket</summary>
          <div className="mt-3">
            <CustodyTrail steps={publicTrail(s)} label="Perjalanan paket" />
          </div>
        </details>
      ) : (
        <div className="border-t border-border pt-3.5">
          <h3 className="mb-3 text-label-lg font-extrabold text-navy">Jejak perjalanan paket</h3>
          <CustodyTrail steps={publicTrail(s)} label="Perjalanan paket" />
        </div>
      )}

      {s.disputes.length > 0 && (
        <section aria-label="Tindak lanjut sanggah" className="flex flex-col gap-2.5 rounded-[14px] bg-[#F8FAFF] p-3.5">
          <h3 className="flex items-center gap-1.5 text-label-lg font-extrabold text-navy">
            <Icon name="report" size={18} className="text-primary" />
            Riwayat sanggah ({s.disputes.length})
          </h3>
          <ul className="flex flex-col gap-2.5">
            {s.disputes.map((d) => (
              <DisputeItem key={d.id} packageId={s.id} d={d} onRefresh={onRefresh} />
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <ButtonLink
          href={`/warga/sanggah?kode=${s.id}`}
          variant="secondary"
          icon="report"
          size={simple ? "lg" : "md"}
          className="flex-1 !rounded-[14px] !border-border !bg-[#EDF3FF] !text-primary hover:!bg-primary-soft"
        >
          Ajukan sanggah paket ini
        </ButtonLink>
        {!simple && (
          <ButtonLink href={`/warga/asisten?kode=${s.id}`} variant="ghost" icon="chat" className="!rounded-[14px]">
            Tanya asisten
          </ButtonLink>
        )}
      </div>
    </article>
  );
}

function DisputeItem({ packageId, d, onRefresh }: { packageId: string; d: PublicDispute; onRefresh: () => Promise<void> }) {
  const { followUpDispute } = useApp();
  const ui = DISPUTE_STATUS_UI[d.status];
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const messages = d.messages ?? [];
  const hasTimeline = messages.length > 0;

  return (
    <li className="flex flex-col gap-2.5 rounded-[12px] border border-border bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-mono-sm font-bold text-navy">{d.id}</span>
        <Badge tone={ui.tone} icon={ui.icon}>{ui.label}</Badge>
      </div>
      <p className="text-body-md text-muted">
        {DISPUTE_CATEGORY_LABEL[d.category]} · Dikirim {formatWaktuLengkap(d.created_at)}
      </p>

      {hasTimeline ? (
        <ol className="flex flex-col gap-2 border-l-2 border-primary-soft pl-3">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`rounded-[10px] p-2.5 ${
                m.sender === "DINSOS"
                  ? m.status_after === "SELESAI"
                    ? "bg-success-soft text-on-success-soft"
                    : "bg-primary-soft text-on-primary-soft"
                  : "bg-[#F8FAFF] text-on-surface"
              }`}
            >
              <p className="text-label-sm">
                {m.sender === "DINSOS" ? "Tanggapan Dinas Sosial" : "Tindak lanjut Anda"} · {formatWaktuLengkap(m.created_at)}
              </p>
              <p className="mt-0.5 text-body-md">{m.note}</p>
            </li>
          ))}
        </ol>
      ) : d.response_note ? (
        <div className={`rounded-[10px] p-3 ${d.status === "SELESAI" ? "bg-success-soft text-on-success-soft" : "bg-primary-soft text-on-primary-soft"}`}>
          <p className="text-label-sm">Tanggapan Dinas Sosial · {formatWaktuLengkap(d.updated_at)}</p>
          <p className="mt-0.5 text-body-md">{d.response_note}</p>
        </div>
      ) : (
        <p className="text-body-md text-muted">Laporan sedang diperiksa Dinas Sosial Kota Makassar.</p>
      )}

      {sent && (
        <p role="status" className="rounded-[10px] bg-success-soft px-3 py-2 text-body-md font-semibold text-on-success-soft">
          Tindak lanjut Anda terkirim ke Dinas Sosial.
        </p>
      )}

      {!open ? (
        <div>
          <Button variant="secondary" icon="chat" onClick={() => { setOpen(true); setSent(false); setErr(null); }} className="!rounded-[14px]">
            {d.status === "SELESAI" ? "Masalah belum selesai? Kirim tindak lanjut" : "Kirim tindak lanjut"}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2 rounded-[12px] border border-border bg-[#F8FAFF] p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (note.trim().length < 5) {
              setErr("Tulis keterangan minimal 5 karakter.");
              return;
            }
            setBusy(true);
            setErr(null);
            const r = await followUpDispute({ package_id: packageId, dispute_id: d.id, note });
            setBusy(false);
            if (!r.ok) {
              setErr(r.reason);
              return;
            }
            setNote("");
            setOpen(false);
            setSent(true);
            await onRefresh();
          }}
        >
          <Field label="Keterangan tambahan" hint="Tanpa menulis NIK atau nomor HP." error={err ?? undefined}>
            {(p) => (
              <TextArea
                {...p}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={400}
                placeholder="Contoh: Paket masih belum diantar ulang hingga sore ini."
                className="!rounded-[12px]"
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" icon="send" disabled={busy} className="!rounded-[14px]">
              {busy ? "Mengirim…" : "Kirim tindak lanjut"}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => { setOpen(false); setErr(null); }} className="!rounded-[14px]">
              Batal
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}
