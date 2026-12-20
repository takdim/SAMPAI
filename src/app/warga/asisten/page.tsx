"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/lib/app-context";
import { toolResponse, type ChatResponse, type ChatTurn, type ToolCall, type ToolResult } from "@/lib/chat";
import { DEMO_PACKAGE_ID } from "@/lib/seed/generate";
import { SpeakButton } from "@/components/SpeakButton";
import { Icon } from "@/components/ui/Icon";
import { LoadingState } from "@/components/ui/States";

interface Bubble {
  id: number;
  who: "warga" | "asisten";
  text: string;
  source?: "gemini" | "aturan";
  links?: { href: string; label: string }[];
}

export default function AsistenPage() {
  return (
    <Suspense fallback={<LoadingState what="asisten" />}>
      <Asisten />
    </Suspense>
  );
}

function Asisten() {
  const { publicLookup } = useApp();
  const params = useSearchParams();
  const initialCode = params.get("kode");
  const [bubbles, setBubbles] = useState<Bubble[]>([
    {
      id: 0,
      who: "asisten",
      text: `Tabe, saya Asisten SAMPAI. Kirim kode paket Anda (contoh ${DEMO_PACKAGE_ID}) untuk cek posisi bansos, atau tanya cara mengajukan sanggah.`,
    },
  ]);
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState(initialCode ? `Paket saya ${initialCode} sudah sampai mana?` : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [bubbles, busy]);

  const runTool = async (c: ToolCall): Promise<ToolResult> => {
    try {
      const results =
        c.name === "cek_status_paket"
          ? await publicLookup({ code: c.args.kode_paket ?? "" })
          : await publicLookup({
              last4: (c.args.empat_digit ?? "").replace(/\D/g, "").slice(0, 4),
              kelurahan: c.args.kelurahan ?? "",
            });
      return { name: c.name, response: toolResponse(results) };
    } catch (e) {
      return { name: c.name, response: { ditemukan: false, galat: (e as Error).message } };
    }
  };

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    setError(null);
    setBubbles((b) => [...b, { id: nextId.current++, who: "warga", text: t }]);
    let h: ChatTurn[] = [...history, { role: "user", text: t }];
    setBusy(true);
    try {
      let codes: string[] = [];
      for (let step = 0; step < 3; step++) {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ history: h }),
        });
        if (!res.ok) {
          throw new Error(
            res.status === 429
              ? "Terlalu banyak pertanyaan dalam waktu singkat. Tunggu sebentar."
              : "Asisten sedang tidak bisa dihubungi.",
          );
        }
        const r = (await res.json()) as ChatResponse;
        if (r.type === "calls") {
          const results = await Promise.all(r.calls.map(runTool));
          codes = results.flatMap((x) =>
            ((x.response.paket as { kode: string }[] | undefined) ?? []).map((p) => p.kode),
          );
          h = [...h, { role: "model_calls", calls: r.calls, raw: r.raw }, { role: "tool", results }];
          continue;
        }
        h = [...h, { role: "model", text: r.text, raw: r.raw }];
        const links = codes.length
          ? [
              { href: `/warga?kode=${codes[0]}`, label: "Lihat perjalanan paket" },
              { href: `/warga/sanggah?kode=${codes[0]}`, label: "Ajukan sanggah" },
            ]
          : /sanggah/i.test(r.text)
            ? [{ href: "/warga/sanggah", label: "Buka formulir sanggah" }]
            : undefined;
        setBubbles((b) => [
          ...b,
          { id: nextId.current++, who: "asisten", text: r.text, source: r.source, links },
        ]);
        break;
      }
      setHistory(h);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <section className="mobile-subtle-shadow flex flex-col gap-3 rounded-[20px] border border-border bg-surface p-5">
      <div>
        <h1 className="font-display text-[1.125rem] font-extrabold text-navy">Tanya asisten</h1>
        <p className="mt-0.5 text-body-md text-muted">
          Asisten hanya membaca paket yang kodenya Anda kirim. Jangan menulis NIK lengkap atau nomor HP.
        </p>
      </div>

      <div
        role="log"
        aria-live="polite"
        aria-label="Percakapan dengan asisten"
        className="flex min-h-[260px] flex-col gap-2.5 pt-1"
      >
        {bubbles.map((b) => (
          <div
            key={b.id}
            className={`flex max-w-[90%] flex-col gap-1 rounded-[14px] p-3 ${
              b.who === "warga"
                ? "self-end bg-navy text-on-navy"
                : "self-start border border-border bg-[#EDF3FF] text-on-surface"
            }`}
          >
            <p
              className={`text-[0.6875rem] font-bold ${
                b.who === "warga" ? "text-on-navy-muted" : "text-muted"
              }`}
            >
              {b.who === "warga"
                ? "Anda"
                : `Asisten${b.source ? (b.source === "gemini" ? " · Gemini" : " · mode tanpa Gemini") : ""}`}
            </p>
            <p className="text-body-md leading-relaxed">{b.text}</p>
            {b.who === "asisten" && (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <SpeakButton
                  text={b.text}
                  label="Bacakan"
                  className="!min-h-9 !rounded-full !border-border !bg-surface !px-3 !text-[0.75rem] font-bold !text-primary hover:!bg-primary-soft"
                />
                {b.links?.map((l) => (
                  <Link
                    key={l.href}
                    href={l.href}
                    className="inline-flex min-h-9 items-center rounded-full bg-surface px-3 text-[0.75rem] font-bold text-primary-strong hover:bg-primary-soft"
                  >
                    {l.label}
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div
            role="status"
            className="flex max-w-[90%] items-center gap-2 self-start rounded-[14px] border border-border bg-[#EDF3FF] p-3 text-body-md text-muted"
          >
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            Sedang menyiapkan jawaban…
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <p role="alert" className="rounded-[12px] bg-danger-soft px-3 py-2 text-body-md font-semibold text-on-danger-soft">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-1" aria-label="Pertanyaan cepat">
        {[
          `Cek paket ${DEMO_PACKAGE_ID}`,
          "Bagaimana kalau saya tidak di rumah?",
          "Paket saya belum sampai",
        ].map((q) => (
          <button
            key={q}
            type="button"
            disabled={busy}
            onClick={() => send(q)}
            className="min-h-10 rounded-full border border-border-strong bg-surface px-3.5 text-label-sm font-bold text-navy hover:bg-[#EDF3FF] disabled:opacity-60"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="flex items-center gap-2 pt-1"
      >
        <div className="flex-1">
          <label htmlFor="pesan" className="sr-only">
            Tulis pertanyaan
          </label>
          <input
            id="pesan"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={500}
            autoComplete="off"
            placeholder="Tulis pertanyaan atau kode paket"
            className="min-h-12 w-full rounded-[14px] border border-border-strong bg-surface px-3.5 text-body-md placeholder:text-muted hover:border-primary"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label="Kirim pertanyaan ke asisten"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-primary text-on-primary transition-colors duration-100 hover:bg-primary-strong disabled:opacity-50"
        >
          <Icon name="send" size={20} />
        </button>
      </form>
    </section>
  );
}
