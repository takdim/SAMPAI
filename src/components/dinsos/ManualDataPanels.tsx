"use client";

import { useState, type FormEvent } from "react";
import { useAppData } from "@/lib/app-context";
import { api } from "@/lib/data/api-client";
import { locationWarnings } from "@/lib/domain/location";
import type { Package, PriorityReason } from "@/lib/domain/types";
import {
  saveDemoKelurahan,
  slugKelurahan,
  toKelurahanObj,
  type KelurahanOption,
} from "@/lib/use-kelurahan";
import { LocationPicker, type PickedLocation } from "@/components/location/LocationPicker";
import { Badge, PackageCode } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field, Select, TextArea, TextInput } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";

export function ManualKelurahanPanel({
  kelurahanList,
  source,
  onAdded,
}: {
  kelurahanList: KelurahanOption[];
  source: "mysql" | "seed";
  onAdded: (createdName: string) => Promise<void> | void;
}) {
  const { mode } = useAppData();
  const [name, setName] = useState("");
  const [kecamatan, setKecamatan] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const cleanName = name.replace(/\s+/g, " ").trim();
    const cleanKec = kecamatan.replace(/\s+/g, " ").trim();
    if (cleanName.length < 2) return setError("Nama kelurahan minimal 2 karakter.");
    if (cleanKec.length < 2) return setError("Nama kecamatan minimal 2 karakter.");
    const hasLat = lat.trim() !== "";
    const hasLng = lng.trim() !== "";
    if (hasLat !== hasLng) {
      return setError("Isi kedua koordinat (lintang dan bujur) atau kosongkan keduanya.");
    }
    const latNum = hasLat ? Number(lat.trim().replace(",", ".")) : null;
    const lngNum = hasLng ? Number(lng.trim().replace(",", ".")) : null;
    if (hasLat && (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || Math.abs(latNum!) > 90 || Math.abs(lngNum!) > 180)) {
      return setError("Koordinat tidak valid (lintang -90..90, bujur -180..180).");
    }

    setBusy(true);
    try {
      if (mode === "server") {
        const res = await api<{ ok: true; kelurahan: KelurahanOption }>("/api/kelurahan", {
          method: "POST",
          body: JSON.stringify({
            name: cleanName,
            kecamatan: cleanKec,
            office_lat: latNum,
            office_lng: lngNum,
          }),
        });
        await onAdded(res.kelurahan.name);
        setSuccess(
          `Kelurahan "${res.kelurahan.name}" (Kec. ${res.kelurahan.kecamatan}) berhasil disimpan ke MySQL dan langsung tersedia di web serta APK SAMPAI Warga.`,
        );
      } else {
        const item: KelurahanOption = {
          id: slugKelurahan(cleanName),
          name: cleanName,
          kecamatan: cleanKec,
          office_lat: latNum,
          office_lng: lngNum,
        };
        const saved = saveDemoKelurahan(item);
        if (!saved.ok) {
          setError(saved.reason);
          return;
        }
        await onAdded(item.name);
        setSuccess(
          `Kelurahan "${item.name}" ditambahkan di Mode Demo (tersimpan di browser ini). Saat tersambung ke MySQL, data akan tersimpan permanen di server.`,
        );
      }
      setName("");
      setKecamatan("");
      setLat("");
      setLng("");
    } catch (err) {
      setError((err as Error).message || "Gagal menambah kelurahan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="tambah-kelurahan"
      className="mb-6 flex flex-col gap-4 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="tambah-kelurahan" className="text-headline-md">
              Tambah kelurahan
            </h2>
            <Badge tone={source === "mysql" ? "success" : "info"}>
              {source === "mysql" ? `MySQL · ${kelurahanList.length} kelurahan` : `Daftar lokal · ${kelurahanList.length} kelurahan`}
            </Badge>
          </div>
          <p className="mt-1 text-body-md text-muted">
            Kelurahan baru yang ditambahkan di sini langsung tampil di form penerima, web Warga, dan APK SAMPAI Warga tanpa build ulang `.apk`.
          </p>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4" noValidate>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Nama kelurahan">
            {(p) => (
              <TextInput
                {...p}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Bulo Gading"
                maxLength={64}
              />
            )}
          </Field>
          <Field label="Kecamatan">
            {(p) => (
              <TextInput
                {...p}
                value={kecamatan}
                onChange={(e) => setKecamatan(e.target.value)}
                placeholder="Contoh: Ujung Pandang"
                maxLength={64}
              />
            )}
          </Field>
          <Field label="Lintang kantor (opsional)">
            {(p) => (
              <TextInput
                {...p}
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="-5.1404"
                inputMode="decimal"
              />
            )}
          </Field>
          <Field label="Bujur kantor (opsional)">
            {(p) => (
              <TextInput
                {...p}
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="119.4092"
                inputMode="decimal"
              />
            )}
          </Field>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" icon="add" disabled={busy}>
            {busy ? "Menyimpan…" : "Tambah kelurahan"}
          </Button>
          <span className="text-body-md text-muted">
            Kosongkan koordinat bila belum ada; sistem memakai pusat Kota Makassar sebagai titik awal peta.
          </span>
        </div>

        <div aria-live="polite">
          {error && <p role="alert" className="text-body-md font-semibold text-danger-strong">{error}</p>}
          {success && (
            <p className="rounded-lg bg-success-soft p-3 text-body-md font-semibold text-on-success-soft">
              {success}
            </p>
          )}
        </div>
      </form>

      <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
        {kelurahanList.map((k) => (
          <span
            key={k.id}
            className="rounded-full border border-border bg-background px-2.5 py-1 text-label-sm font-medium text-on-surface"
          >
            {k.name}
            {k.kecamatan && k.kecamatan !== "-" ? ` · ${k.kecamatan}` : ""}
          </span>
        ))}
      </div>
    </section>
  );
}

export function ManualRecipientPanel({
  kelurahanList,
  preferredKelurahan,
}: {
  kelurahanList: KelurahanOption[];
  preferredKelurahan?: string;
}) {
  const { addRecipient } = useAppData();
  const [open, setOpen] = useState(false);
  const [nama, setNama] = useState("");
  const [kelName, setKelName] = useState(preferredKelurahan || kelurahanList[0]?.name || "Mangasa");
  const [rt, setRt] = useState("01");
  const [rw, setRw] = useState("01");
  const [itemType, setItemType] = useState("Beras 10 kg");
  const [priority, setPriority] = useState<"" | PriorityReason>("");
  const [patokan, setPatokan] = useState("");
  const [lokasi, setLokasi] = useState<PickedLocation | null>(null);
  const [pickerKey, setPickerKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ pkg: Package; kode4: string } | null>(null);

  const selectedOpt =
    kelurahanList.find((k) => k.name === kelName) ?? kelurahanList[0];
  const kelObj = toKelurahanObj(selectedOpt);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreated(null);
    const cleanNama = nama.replace(/\s+/g, " ").trim();
    const cleanRt = rt.replace(/\D/g, "").slice(0, 3);
    const cleanRw = rw.replace(/\D/g, "").slice(0, 3);
    const cleanItem = itemType.replace(/\s+/g, " ").trim();

    if (cleanNama.length < 2) return setError("Nama penerima minimal 2 karakter.");
    if (!selectedOpt) return setError("Pilih kelurahan terlebih dahulu.");
    if (!/^\d{1,3}$/.test(cleanRt) || !/^\d{1,3}$/.test(cleanRw)) {
      return setError("RT dan RW harus berupa angka 1 sampai 3 digit.");
    }
    if (!cleanItem) return setError("Isi jenis bantuan (contoh: Beras 10 kg).");
    if (!lokasi) return setError("Pilih titik lokasi rumah penerima pada peta atau pakai tombol GPS.");

    const warnings = locationWarnings({ lat: lokasi.lat, lng: lokasi.lng }, kelObj);
    const confirmed = warnings.length === 0 || lokasi.dikonfirmasi_untuk === kelObj.name;
    if (!confirmed) {
      return setError("Centang konfirmasi peringatan lokasi di bawah peta sebelum menyimpan.");
    }

    setBusy(true);
    try {
      const r = await addRecipient({
        nama: cleanNama,
        kelurahan: selectedOpt.name,
        rt: cleanRt,
        rw: cleanRw,
        item_type: cleanItem,
        priority: priority === "LANSIA" || priority === "DISABILITAS" ? priority : null,
        lokasi: {
          lat: lokasi.lat,
          lng: lokasi.lng,
          alamat_teks: lokasi.alamat_teks,
          patokan: patokan.trim(),
          sumber_lokasi: lokasi.sumber_lokasi,
          akurasi_meter: lokasi.akurasi_meter,
          dikonfirmasi: lokasi.dikonfirmasi_untuk === kelObj.name,
        },
      });
      if (!r.ok) {
        setError(r.reason);
        return;
      }
      setCreated({ pkg: r.pkg, kode4: r.kode4 });
      setNama("");
      setPatokan("");
      setLokasi(null);
      setPickerKey((k) => k + 1);
    } catch (err) {
      setError((err as Error).message || "Gagal menambah penerima manual.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="tambah-penerima-manual"
      className="mb-6 flex flex-col gap-4 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="tambah-penerima-manual" className="text-headline-md">
              Tambah penerima manual
            </h2>
            <Badge tone="neutral">Tanpa NIK</Badge>
          </div>
          <p className="mt-1 text-body-md text-muted">
            Buat 1 paket baru lengkap dengan kode QR dan 4 angka kunci cek status. Nama otomatis disamarkan sebelum disimpan.
          </p>
        </div>
        <Button
          type="button"
          variant={open ? "secondary" : "primary"}
          icon={open ? "close" : "add"}
          onClick={() => {
            if (!open && preferredKelurahan && kelurahanList.some((k) => k.name === preferredKelurahan)) {
              setKelName(preferredKelurahan);
            }
            setOpen((v) => !v);
            setError(null);
          }}
        >
          {open ? "Tutup form" : "Tambah penerima"}
        </Button>
      </div>

      {open && (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4 border-t border-border pt-4" noValidate>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Nama penerima (otomatis disamarkan)" hint="Contoh: Dg. Sangkala menjadi D*** S***.">
              {(p) => (
                <TextInput
                  {...p}
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Nama penerima (tanpa NIK)"
                  maxLength={80}
                />
              )}
            </Field>
            <Field label="Kelurahan">
              {(p) => (
                <Select
                  {...p}
                  value={selectedOpt?.name ?? ""}
                  onChange={(e) => {
                    setKelName(e.target.value);
                    setLokasi(null);
                    setPickerKey((k) => k + 1);
                  }}
                >
                  {kelurahanList.map((k) => (
                    <option key={k.id} value={k.name}>
                      Kel. {k.name}{k.kecamatan && k.kecamatan !== "-" ? ` (Kec. ${k.kecamatan})` : ""}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>

          <div className="grid gap-3 md:grid-cols-4">
            <Field label="RT">
              {(p) => (
                <TextInput
                  {...p}
                  value={rt}
                  onChange={(e) => setRt(e.target.value.replace(/\D/g, "").slice(0, 3))}
                  inputMode="numeric"
                  placeholder="01"
                />
              )}
            </Field>
            <Field label="RW">
              {(p) => (
                <TextInput
                  {...p}
                  value={rw}
                  onChange={(e) => setRw(e.target.value.replace(/\D/g, "").slice(0, 3))}
                  inputMode="numeric"
                  placeholder="01"
                />
              )}
            </Field>
            <Field label="Jenis bantuan">
              {(p) => (
                <TextInput
                  {...p}
                  value={itemType}
                  onChange={(e) => setItemType(e.target.value)}
                  placeholder="Beras 10 kg"
                  maxLength={80}
                />
              )}
            </Field>
            <Field label="Prioritas antar">
              {(p) => (
                <Select
                  {...p}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as "" | PriorityReason)}
                >
                  <option value="">Umum</option>
                  <option value="LANSIA">Lansia</option>
                  <option value="DISABILITAS">Disabilitas</option>
                </Select>
              )}
            </Field>
          </div>

          <LocationPicker
            key={pickerKey}
            kelurahan={kelObj}
            value={lokasi}
            onChange={setLokasi}
            patokan={patokan}
          />

          <Field
            label="Patokan rumah untuk petugas antar"
            hint="Jangan menulis NIK atau nomor HP."
          >
            {(p) => (
              <TextArea
                {...p}
                rows={2}
                value={patokan}
                onChange={(e) => setPatokan(e.target.value)}
                placeholder="Contoh: Lorong 2, rumah pagar biru depan musala."
                maxLength={200}
              />
            )}
          </Field>

          <p className="flex items-start gap-2 text-body-md text-muted">
            <Icon name="lock" size={16} className="mt-0.5 shrink-0" />
            Paket baru langsung berstatus Tervalidasi (siap cetak QR dan keluar gudang).
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" icon="check" disabled={busy}>
              {busy ? "Menyimpan…" : "Simpan penerima dan buat paket"}
            </Button>
          </div>
        </form>
      )}

      <div aria-live="polite">
        {error && <p role="alert" className="text-body-md font-semibold text-danger-strong">{error}</p>}
        {created && (
          <div className="flex flex-col gap-2 rounded-lg bg-success-soft p-4 text-on-success-soft">
            <p className="text-label-lg">
              Penerima baru berhasil dibuat untuk Kel. {created.pkg.kelurahan} ({created.pkg.rt_rw}).
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <PackageCode code={created.pkg.id} size="sm" />
              <span className="rounded-md bg-surface px-2.5 py-1 font-mono text-mono-sm font-bold text-navy">
                Kunci 4 digit: {created.kode4}
              </span>
            </div>
            <p className="text-body-md">
              Catat 4 angka kunci di atas bila ingin mencoba fitur Lupa kode? di SAMPAI Warga (kunci mentah hanya ditampilkan sekali ini).
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
