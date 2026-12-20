import type { DisputeCategory, PublicStatus } from "./types";

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function isCanceledOrTimeout(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "AbortError" || /abort|cancel/i.test(err.message);
}

async function postJson<T>(baseUrl: string, path: string, body: unknown, timeoutMs = 20_000): Promise<T> {
  const base = normalizeBaseUrl(baseUrl);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new Error(`Respons server (${base}) tidak valid. Pastikan memakai port 3005.`);
      }
    }
    if (!res.ok) {
      const msg =
        (typeof data.error === "string" && data.error) ||
        (typeof data.reason === "string" && data.reason) ||
        `Server menolak permintaan (${res.status}).`;
      throw new Error(msg);
    }
    return data as T;
  } catch (err) {
    if (isCanceledOrTimeout(err)) {
      throw new Error(
        `Koneksi ke ${base} melebihi batas waktu atau dibatalkan. Pastikan HP & laptop satu Wi-Fi dan alamat server benar.`,
      );
    }
    if (err instanceof Error && /network request failed|fetch failed|failed to fetch/i.test(err.message)) {
      throw new Error(
        `Tidak dapat terhubung ke server SAMPAI (${base}). Ketuk ikon server di kanan atas untuk mengecek alamat IP.`,
      );
    }
    if (err instanceof Error) throw err;
    throw new Error("Tidak dapat terhubung ke server SAMPAI.");
  } finally {
    clearTimeout(timer);
  }
}

export async function testServer(baseUrl: string): Promise<{ mysql: boolean }> {
  const base = normalizeBaseUrl(baseUrl);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(`${base}/api/status`, {
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    const data = (await res.json()) as { mysql?: boolean };
    if (typeof data.mysql !== "boolean") {
      throw new Error("Alamat ini bukan server API SAMPAI (pastikan port 3005).");
    }
    return { mysql: data.mysql };
  } catch (err) {
    if (isCanceledOrTimeout(err)) {
      throw new Error(`Koneksi timeout ke ${base}. Pastikan HP dan laptop di jaringan yang sama.`);
    }
    throw new Error(err instanceof Error ? err.message : "Tidak dapat terhubung ke server SAMPAI.");
  } finally {
    clearTimeout(timer);
  }
}

export type KelurahanOption = { id: string; name: string; kecamatan: string };

export async function fetchKelurahanList(
  baseUrl: string,
): Promise<{ kelurahan: KelurahanOption[]; source: "mysql" | "seed" }> {
  const base = normalizeBaseUrl(baseUrl);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(`${base}/api/kelurahan`, {
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Gagal memuat daftar kelurahan (${res.status}).`);
    const data = (await res.json()) as { kelurahan?: unknown; source?: string };
    if (!Array.isArray(data.kelurahan)) {
      throw new Error("Format daftar kelurahan tidak valid.");
    }
    const kelurahan: KelurahanOption[] = data.kelurahan
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object" && typeof (x as Record<string, unknown>).name === "string"))
      .map((x) => ({
        id: typeof x.id === "string" ? x.id : String(x.name),
        name: String(x.name).trim(),
        kecamatan: typeof x.kecamatan === "string" ? x.kecamatan : "-",
      }))
      .filter((x) => x.name.length > 0);
    return { kelurahan, source: data.source === "mysql" ? "mysql" : "seed" };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupPublicStatus(baseUrl: string, code: string): Promise<{ results: PublicStatus[] }> {
  return postJson<{ results: PublicStatus[] }>(baseUrl, "/api/warga/status", { code: code.trim() }, 20_000);
}

export async function lookupPublicStatusByDigits(
  baseUrl: string,
  last4: string,
  kelurahan: string,
): Promise<{ results: PublicStatus[] }> {
  return postJson<{ results: PublicStatus[] }>(baseUrl, "/api/warga/status", { last4, kelurahan }, 20_000);
}

export async function submitPublicDispute(
  baseUrl: string,
  payload: { package_id: string; category: DisputeCategory; description: string; photo_data_url?: string | null },
): Promise<{ ticket: string }> {
  return postJson<{ ticket: string }>(baseUrl, "/api/warga/sanggah", payload, 25_000);
}

export type ChatTurn =
  | { role: "user"; text: string }
  | { role: "model"; text: string; raw?: unknown }
  | { role: "model_calls"; calls: { name: string; args: Record<string, string> }[]; raw?: unknown }
  | { role: "tool"; results: { name: string; response: Record<string, unknown> }[] };

export type ChatResponse =
  | { type: "text"; text: string; raw?: unknown; source: "gemini" | "aturan" }
  | { type: "calls"; calls: { name: string; args: Record<string, string> }[]; raw?: unknown; source: "gemini" | "aturan" };

export async function sendChatTurn(baseUrl: string, history: ChatTurn[]): Promise<ChatResponse> {
  return postJson<ChatResponse>(baseUrl, "/api/ai/chat", { history }, 45_000);
}
