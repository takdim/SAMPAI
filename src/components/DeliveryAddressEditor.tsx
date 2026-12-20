"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAppData } from "@/lib/app-context";
import { api } from "@/lib/data/api-client";
import { KELURAHAN, kelurahanByName } from "@/lib/seed/kelurahan";
import { toKelurahanObj, useKelurahanOptions, type KelurahanOption } from "@/lib/use-kelurahan";
import { locationWarnings, navigationUrl, SUMBER_LABEL } from "@/lib/domain/location";
import { STATUS_LABEL } from "@/lib/domain/status";
import { formatAngka } from "@/lib/domain/format";
import type { Package, RecipientLocation } from "@/lib/domain/types";
import { Badge, PackageCode } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { LocationPicker, type PickedLocation } from "@/components/location/LocationPicker";
import { Icon } from "@/components/ui/Icon";
import { EmptyState } from "@/components/ui/States";

const PAGE = 25;

export function DeliveryAddressEditor({
  stacked = false,
  kelurahanOptions,
}: {
  stacked?: boolean;
  kelurahanOptions?: KelurahanOption[];
} = {}) {
  const { user, mode, snapshot, locById, saveLocation, logAccess } = useAppData();
  const { kelurahanList: fetchedKelList } = useKelurahanOptions(mode);
  const kelOptions = kelurahanOptions ?? fetchedKelList;
  const isKelurahan = user?.role === "petugas_kelurahan";
  const fixedKel = isKelurahan ? user?.kelurahan ?? "" : "";

  const [selected, setSelected] = useState<Package | null>(null);
  const [lokasi, setLokasi] = useState<PickedLocation | null>(null);
  const [patokan, setPatokan] = useState("");
  const [pickerKey, setPickerKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ pkg: Package; location: RecipientLocation } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const [viewLoc, setViewLoc] = useState<{ pkg: Package; loc: RecipientLocation } | null>(null);
  const [serverFilledIds, setServerFilledIds] = useState<Set<string>>(new Set());
  const [locLoaded, setLocLoaded] = useState(!(isKelurahan && mode === "server"));

  const [q, setQ] = useState("");
  const [kel, setKel] = useState(fixedKel);
  const [addrFilter, setAddrFilter] = useState<"" | "BELUM" | "LENGKAP">("");
  const [page, setPage] = useState(0);

  const editorRef = useRef<HTMLElement>(null);
  const viewRef = useRef<HTMLElement>(null);

  // Petugas kelurahan di mode server tidak menerima koordinat di snapshot;
  // ambil hanya daftar package_id yang sudah punya lokasi agar indikator tetap akurat.
  useEffect(() => {
    if (!isKelurahan || mode !== "server") {
      setLocLoaded(true);
      return;
    }
    let active = true;
    api<{ ids: string[] }>("/api/paket/lokasi")
      .then((r) => {
        if (active) {
          setServerFilledIds(new Set(r.ids));
          setLocLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLocLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isKelurahan, mode, saved]);

  useEffect(() => {
    if (!viewLoc || !viewRef.current) return;
    viewRef.current.scrollIntoView({ block: "start" });
    viewRef.current.focus({ preventScroll: true });
  }, [viewLoc]);

  useEffect(() => {
    if (!selected || !editorRef.current) return;
    editorRef.current.scrollIntoView({ block: "nearest" });
    editorRef.current.focus({ preventScroll: true });
  }, [selected]);

  const hasAddress = (pkgId: string) => {
    if (isKelurahan && mode === "server") return serverFilledIds.has(pkgId);
    return locById.has(pkgId);
  };

  const kelObj = useMemo(() => {
    if (!selected) return KELURAHAN[0];
    const match = kelOptions.find((k) => k.name.toLowerCase() === selected.kelurahan.toLowerCase());
    if (match) return toKelurahanObj(match);
    return kelurahanByName(selected.kelurahan) ?? KELURAHAN[0];
  }, [selected, kelOptions]);

  const baseList = useMemo(() => {
    return snapshot.packages.filter((p) => !fixedKel || p.kelurahan === fixedKel);
  }, [snapshot.packages, fixedKel]);

  const incompleteCount = useMemo(
    () => baseList.filter((p) => !hasAddress(p.id)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseList, locById, serverFilledIds, isKelurahan, mode],
  );

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return baseList
      .filter((p) => {
        if (kel && p.kelurahan !== kel) return false;
        if (addrFilter === "BELUM" && hasAddress(p.id)) return false;
        if (addrFilter === "LENGKAP" && !hasAddress(p.id)) return false;
        if (s && !p.id.toLowerCase().includes(s) && !p.recipient_masked_name.toLowerCase().includes(s)) return false;
        return true;
      })
      .sort((a, b) => {
        const aMissing = Number(!hasAddress(a.id));
        const bMissing = Number(!hasAddress(b.id));
        return bMissing - aMissing || Number(Boolean(b.manual_entry)) - Number(Boolean(a.manual_entry)) || b.created_at - a.created_at || a.id.localeCompare(b.id);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseList, kel, addrFilter, q, locById, serverFilledIds, isKelurahan, mode]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const shown = list.slice(page * PAGE, page * PAGE + PAGE);

  const selectRecipient = (pkg: Package) => {
    const existing = locById.get(pkg.id);
    setSelected(pkg);
    setSaved(null);
    setFailure(null);
    setErrors({});
    setPatokan(existing?.patokan ?? "");
    if (existing) {
      setLokasi({
        lat: existing.lat,
        lng: existing.lng,
        alamat_teks: existing.alamat_teks,
        sumber_lokasi: existing.sumber_lokasi,
        akurasi_meter: existing.akurasi_meter,
        dikonfirmasi_untuk: pkg.kelurahan,
      });
    } else {
      setLokasi(null);
    }
    setPickerKey((k) => k + 1);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const err: Record<string, string> = {};
    if (!lokasi) {
      err.lokasi = "Lokasi rumah wajib dipilih. Geser peta, cari alamat, atau pakai GPS, lalu tekan Simpan lokasi.";
    } else if (locationWarnings(lokasi, kelObj).length && lokasi.dikonfirmasi_untuk !== kelObj.name) {
      err.lokasi = "Lokasi perlu dikonfirmasi untuk kelurahan penerima (lihat ringkasan lokasi).";
    }
    setErrors(err);
    if (Object.keys(err).length || !lokasi) return;

    setBusy(true);
    setFailure(null);
    const r = await saveLocation(selected.id, {
      lat: lokasi.lat,
      lng: lokasi.lng,
      alamat_teks: lokasi.alamat_teks,
      patokan,
      sumber_lokasi: lokasi.sumber_lokasi,
      akurasi_meter: lokasi.akurasi_meter,
      dikonfirmasi: lokasi.dikonfirmasi_untuk === kelObj.name,
    });
    setBusy(false);
    if (r.ok) {
      setSaved({ pkg: selected, location: r.location });
      if (isKelurahan && mode === "server") {
        setServerFilledIds((prev) => new Set([...prev, selected.id]));
      }
      setSelected(null);
      setLokasi(null);
      setPatokan("");
    } else {
      setFailure(r.reason);
    }
  };

  return (
    <div className={stacked ? "flex flex-col gap-6" : "grid gap-6 xl:grid-cols-[460px_1fr]"}>
      <section
        ref={editorRef}
        tabIndex={-1}
        aria-labelledby="form-alamat"
        className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5"
      >
        <h2 id="form-alamat" className="text-headline-md">
          {selected ? "Lengkapi alamat pengantaran" : "Pilih penerima"}
        </h2>
        <p className="flex items-start gap-2 rounded-md bg-primary-soft p-3 text-body-md text-on-primary-soft">
          <Icon name="lock" size={18} className="mt-0.5 shrink-0" />
          Hanya melengkapi lokasi rumah dan patokan untuk penerima yang sudah ada di daftar dari Perlinsos (data simulasi). Tidak ada kolom NIK maupun kolom kelayakan.
        </p>

        {!selected ? (
          <EmptyState
            icon="location_on"
            title="Belum ada penerima dipilih"
          >
            Pilih salah satu penerima dari daftar di samping (utama yang berstatus Alamat belum diisi), lalu atur pin lokasi rumah dan patokan untuk petugas antar.
          </EmptyState>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <div className="rounded-lg border border-border bg-background p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <PackageCode code={selected.id} size="sm" />
                <Badge tone={hasAddress(selected.id) ? "success" : "warning"}>
                  {hasAddress(selected.id) ? "Alamat lengkap" : "Alamat belum diisi"}
                </Badge>
              </div>
              <p className="mt-2 text-label-lg">{selected.recipient_masked_name}</p>
              <p className="text-body-md text-muted">
                Kel. {selected.kelurahan} · {selected.rt_rw} · {STATUS_LABEL[selected.status]}
              </p>
            </div>

            <LocationPicker
              key={pickerKey}
              kelurahan={kelObj}
              value={lokasi}
              onChange={setLokasi}
              patokan={patokan}
              error={errors.lokasi}
            />

            <Field
              label="Patokan untuk petugas antar"
              hint="Contoh: Lorong 3, rumah pagar hijau sebelah masjid. Jangan menulis NIK atau nomor HP."
            >
              {(p) => (
                <TextArea
                  {...p}
                  rows={2}
                  maxLength={200}
                  value={patokan}
                  onChange={(e) => setPatokan(e.target.value)}
                  placeholder="Tulis patokan rumah penerima"
                />
              )}
            </Field>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg" icon="pin_drop" disabled={busy}>
                {busy ? "Menyimpan…" : "Simpan alamat pengantaran"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => { setSelected(null); setErrors({}); setFailure(null); }}>
                Batal
              </Button>
            </div>
          </form>
        )}

        <div aria-live="polite">
          {failure && <p role="alert" className="text-body-md text-danger-strong">{failure}</p>}
          {saved && (
            <div className="flex flex-col gap-1 rounded-lg bg-success-soft p-4 text-on-success-soft">
              <p className="text-label-lg">Alamat pengantaran tersimpan</p>
              <p className="text-body-md">
                Paket <span className="font-mono font-semibold">{saved.pkg.id}</span> ({saved.pkg.recipient_masked_name}, Kel. {saved.pkg.kelurahan}) kini berstatus <strong>Alamat lengkap</strong> dan sudah bisa masuk tahap Dalam pengantaran.
              </p>
              <p className="text-body-md">
                Patokan: {saved.location.patokan || "belum diisi"}
              </p>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="daftar-penerima" className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="daftar-penerima" className="text-headline-md">
            Daftar penerima ({formatAngka(list.length)})
          </h2>
          {!locLoaded ? (
            <Badge tone="neutral" icon="schedule">
              Memuat status alamat…
            </Badge>
          ) : incompleteCount > 0 ? (
            <Badge tone="warning" icon="schedule">
              {formatAngka(incompleteCount)} alamat belum diisi
            </Badge>
          ) : (
            <Badge tone="success" icon="check_circle">
              Semua alamat lengkap
            </Badge>
          )}
        </div>

        <div className={`mt-3 grid gap-3 ${isKelurahan ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <Field label="Cari kode paket atau inisial">
            {(p) => (
              <TextInput
                {...p}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(0);
                }}
                placeholder="PKT-XXXX-XX"
              />
            )}
          </Field>
          {!isKelurahan && (
            <Field label="Kelurahan">
              {(p) => (
                <Select
                  {...p}
                  value={kel}
                  onChange={(e) => {
                    setKel(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="">Semua kelurahan</option>
                  {kelOptions.map((k) => (
                    <option key={k.id} value={k.name}>
                      {k.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}
          <Field label="Status alamat">
            {(p) => (
              <Select
                {...p}
                value={addrFilter}
                onChange={(e) => {
                  setAddrFilter(e.target.value as "" | "BELUM" | "LENGKAP");
                  setPage(0);
                }}
              >
                <option value="">Semua status alamat</option>
                <option value="BELUM">Alamat belum diisi</option>
                <option value="LENGKAP">Alamat lengkap</option>
              </Select>
            )}
          </Field>
        </div>

        {viewLoc && (
          <section
            ref={viewRef}
            tabIndex={-1}
            aria-label={`Lokasi rumah ${viewLoc.pkg.recipient_masked_name}`}
            className="mt-3 scroll-mt-20 flex flex-col gap-2 rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-title-md">
                Lokasi rumah {viewLoc.pkg.recipient_masked_name} · <PackageCode code={viewLoc.pkg.id} size="sm" />
              </h3>
              <Button variant="ghost" icon="close" onClick={() => setViewLoc(null)}>
                Tutup
              </Button>
            </div>
            <dl className="grid gap-1 text-body-md">
              <div><dt className="inline font-semibold">Alamat: </dt><dd className="inline">{viewLoc.loc.alamat_teks}</dd></div>
              <div><dt className="inline font-semibold">Patokan: </dt><dd className="inline">{viewLoc.loc.patokan || "belum diisi"}</dd></div>
              <div><dt className="inline font-semibold">RT/RW: </dt><dd className="inline">RT {viewLoc.loc.rt} / RW {viewLoc.loc.rw}</dd></div>
              <div><dt className="inline font-semibold">Sumber: </dt><dd className="inline">{SUMBER_LABEL[viewLoc.loc.sumber_lokasi]}{viewLoc.loc.akurasi_meter !== null ? ` (±${viewLoc.loc.akurasi_meter} m)` : ""} · diperbarui oleh {viewLoc.loc.diperbarui_oleh}</dd></div>
            </dl>
            <p className="flex items-center gap-2 text-body-md text-muted">
              <Icon name="lock" size={16} /> Data pribadi. Pembukaan ini tercatat di log akses.
            </p>
            <a
              href={navigationUrl(viewLoc.loc)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center gap-2 self-start rounded-md border border-border-strong px-4 text-label-lg hover:bg-primary-soft"
            >
              <Icon name="directions" size={20} /> Buka di Google Maps (tab baru)
            </a>
          </section>
        )}

        {shown.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="Tidak ada penerima yang cocok"
              action={
                <Button variant="secondary" onClick={() => { setQ(""); if (!isKelurahan) setKel(""); setAddrFilter(""); }}>
                  Hapus saringan
                </Button>
              }
            >
              Periksa ejaan kode paket atau ubah filter status alamat.
            </EmptyState>
          </div>
        ) : (
          <>
            {stacked ? (
              <ul className="mt-3 flex flex-col gap-3">
                {shown.map((p) => {
                  const complete = hasAddress(p.id);
                  return (
                    <li
                      key={p.id}
                      className={`flex flex-col gap-2 rounded-lg border p-3 ${
                        selected?.id === p.id ? "border-primary bg-primary-soft/50" : "border-border bg-surface"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <PackageCode code={p.id} size="sm" />
                          {p.manual_entry && <Badge tone="info">Impor Perlinsos</Badge>}
                        </div>
                        {complete ? (
                          <Badge tone="success" icon="check_circle">Alamat lengkap</Badge>
                        ) : (
                          <Badge tone="warning" icon="schedule">Alamat belum diisi</Badge>
                        )}
                      </div>
                      <p className="text-body-md font-medium">{p.recipient_masked_name}</p>
                      <p className="text-body-md text-muted">
                        Kel. {p.kelurahan} · {p.rt_rw} · {STATUS_LABEL[p.status]}
                      </p>
                      <Button
                        variant={complete ? "secondary" : "primary"}
                        icon="edit_location"
                        aria-label={`${complete ? "Ubah" : "Isi"} alamat pengantaran ${p.recipient_masked_name}, paket ${p.id}`}
                        onClick={() => selectRecipient(p)}
                        className="self-start"
                      >
                        {complete ? "Ubah alamat" : "Isi alamat"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-lg border border-border bg-surface">
                <table className="w-full min-w-[740px] text-left text-body-md">
                  <thead className="border-b border-border bg-background text-label-sm text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3">Kode paket</th>
                      <th scope="col" className="px-4 py-3">Penerima</th>
                      <th scope="col" className="px-4 py-3">Wilayah</th>
                      <th scope="col" className="px-4 py-3">Status paket</th>
                      <th scope="col" className="px-4 py-3">Status alamat</th>
                      <th scope="col" className="px-4 py-3">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {shown.map((p) => {
                      const complete = hasAddress(p.id);
                      const loc = locById.get(p.id);
                      return (
                        <tr key={p.id} className={selected?.id === p.id ? "bg-primary-soft/50" : undefined}>
                          <td className="px-4 py-2">
                            <PackageCode code={p.id} size="sm" />
                            {p.manual_entry && <Badge tone="info" className="ml-1">Impor Perlinsos</Badge>}
                          </td>
                          <td className="px-4 py-2">{p.recipient_masked_name}</td>
                          <td className="px-4 py-2">Kel. {p.kelurahan} · {p.rt_rw}</td>
                          <td className="px-4 py-2">{STATUS_LABEL[p.status]}</td>
                          <td className="px-4 py-2">
                            {complete ? (
                              <Badge tone="success" icon="check_circle">Alamat lengkap</Badge>
                            ) : (
                              <Badge tone="warning" icon="schedule">Alamat belum diisi</Badge>
                            )}
                          </td>
                          <td className="px-4 py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <Button
                                variant={complete ? "ghost" : "secondary"}
                                icon="edit_location"
                                aria-label={`${complete ? "Ubah" : "Isi"} alamat pengantaran ${p.recipient_masked_name}, paket ${p.id}`}
                                onClick={() => selectRecipient(p)}
                              >
                                {complete ? "Ubah" : "Isi alamat"}
                              </Button>
                              {!isKelurahan && loc && (
                                <Button
                                  variant="ghost"
                                  icon="location_on"
                                  aria-label={`Lihat lokasi rumah ${p.recipient_masked_name}, paket ${p.id}`}
                                  onClick={() => {
                                    setViewLoc({ pkg: p, loc });
                                    logAccess("LIHAT_LOKASI_PENERIMA", `Lokasi ${p.id}`);
                                  }}
                                >
                                  Lihat
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <nav aria-label="Halaman daftar penerima" className="mt-3 flex items-center justify-between gap-2">
              <Button variant="secondary" icon="chevron_left" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Sebelumnya
              </Button>
              <span className="text-body-md text-muted">
                Halaman {page + 1} dari {pages}
              </span>
              <Button variant="secondary" iconRight="chevron_right" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
                Berikutnya
              </Button>
            </nav>
          </>
        )}
      </section>
    </div>
  );
}
