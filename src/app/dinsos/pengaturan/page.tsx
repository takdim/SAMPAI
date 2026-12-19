"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAppData } from "@/lib/app-context";
import { MAX_RADIUS_ANTAR_M, MIN_RADIUS_ANTAR_M, sanitizeDeliveryRadiusM } from "@/lib/domain/location";
import { PageHeader } from "@/components/dinsos/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, TextInput } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";

const PRESETS = [25, 50, 100, 150];

export default function PengaturanPage() {
  const { deliveryRadiusM, saveDeliveryRadius, mode } = useAppData();
  const [input, setInput] = useState(String(deliveryRadiusM));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  useEffect(() => {
    setInput(String(deliveryRadiusM));
  }, [deliveryRadiusM]);

  const parsed = sanitizeDeliveryRadiusM(input);
  const dirty = parsed.ok && parsed.value !== deliveryRadiusM;

  const onSave = async () => {
    if (!parsed.ok) return;
    setBusy(true);
    setFeedback(null);
    const r = await saveDeliveryRadius(parsed.value);
    setBusy(false);
    if (r.ok) {
      setFeedback({
        tone: "success",
        text: `Batas jarak pengantaran disimpan menjadi ${r.delivery_radius_m} m. Aturan langsung berlaku di server, web petugas, dan aplikasi mobile.`,
      });
    } else {
      setFeedback({ tone: "danger", text: r.reason });
    }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Pengaturan jarak antar"
        desc="Atur jarak maksimal antara posisi GPS kurir dan pin rumah penerima agar bukti terima dapat diselesaikan."
      />

      <section className="flex flex-col gap-5 rounded-lg border border-border bg-surface p-5">
        <div className="flex items-start gap-3 rounded-md bg-primary-soft p-4 text-on-primary-soft">
          <Icon name="pin_drop" size={22} className="mt-0.5 shrink-0" />
          <div className="flex flex-col gap-1 text-body-md">
            <p className="text-label-lg">Batas aktif saat ini: {deliveryRadiusM} meter</p>
            <p>
              Agen Perlinsos tidak dapat menyelesaikan pengiriman jika posisinya lebih jauh dari{" "}
              <strong>{deliveryRadiusM} m</strong> dari titik rumah penerima. Server menolak pengiriman di luar batas
              sebagai pencegahan tambahan.
            </p>
          </div>
        </div>

        <Field
          id="radius-antar"
          label={`Jarak maksimal (meter, ${MIN_RADIUS_ANTAR_M}–${MAX_RADIUS_ANTAR_M} m)`}
          hint="Bawaan: 50 m. Pilih angka lebih besar jika sinyal GPS di lapangan sering meleset."
          error={input.trim() !== "" && !parsed.ok ? parsed.reason : null}
        >
          {(fieldProps) => (
            <div className="flex flex-wrap items-center gap-2">
              <TextInput
                {...fieldProps}
                type="number"
                inputMode="numeric"
                min={MIN_RADIUS_ANTAR_M}
                max={MAX_RADIUS_ANTAR_M}
                step={5}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setFeedback(null);
                }}
                className="w-36 font-mono"
              />
              <span className="text-body-md text-muted">meter</span>
            </div>
          )}
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label-sm text-muted">Pilihan cepat:</span>
          {PRESETS.map((m) => {
            const active = parsed.ok && parsed.value === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setInput(String(m));
                  setFeedback(null);
                }}
                className={`min-h-10 rounded-full border px-4 text-label-lg transition ${
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-border-strong bg-surface text-on-surface hover:bg-primary-soft"
                }`}
              >
                {m} m{m === 50 ? " (bawaan)" : ""}
              </button>
            );
          })}
        </div>

        {feedback && (
          <p
            role={feedback.tone === "success" ? "status" : "alert"}
            className={`flex items-start gap-2 rounded-md p-3 text-body-md ${
              feedback.tone === "success"
                ? "bg-success-soft text-on-success-soft"
                : "bg-danger-soft text-on-danger-soft"
            }`}
          >
            <Icon name={feedback.tone === "success" ? "check_circle" : "error"} size={20} className="mt-0.5 shrink-0" />
            {feedback.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="text-body-md text-muted">
            Perubahan dicatat di{" "}
            <Link href="/dinsos/akses" className="text-primary-strong underline">
              Log akses data
            </Link>
            {mode === "server" ? " (tersimpan di MySQL)." : " (tersimpan di Mode Demo)."}
          </p>
          <Button
            icon="check"
            onClick={() => void onSave()}
            disabled={busy || !parsed.ok || !dirty}
          >
            {busy ? "Menyimpan…" : "Simpan jarak antar"}
          </Button>
        </div>
      </section>
    </div>
  );
}
