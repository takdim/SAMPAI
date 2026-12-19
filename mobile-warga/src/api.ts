import type { DisputeCategory, PublicStatus } from "./types";

async function postJson<T>(baseUrl: string, path: string, body: unknown, timeoutMs = 12_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    if (!res.ok) {
      const msg =
        (typeof data.error === "string" && data.error) ||
        (typeof data.reason === "string" && data.reason) ||
        `Server menolak permintaan (${res.status}).`;
      throw new Error(msg);
    }
    return data as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Koneksi ke server melebihi batas waktu. Periksa alamat server atau Wi-Fi.");
    }
    if (err instanceof Error) throw err;
    throw new Error("Tidak dapat terhubung ke server SAMPAI.");
  } finally {
    clearTimeout(timer);
  }
}

export async function testServer(baseUrl: string): Promise<{ mysql: boolean }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8_000);
  try {
    const res = await fetch(`${baseUrl}/api/status`, {
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    const data = (await res.json()) as { mysql?: boolean };
    if (typeof data.mysql !== "boolean") {
      throw new Error("Alamat ini bukan server API SAMPAI (pastikan port 3005).");
    }
    return { mysql: data.mysql };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Koneksi timeout. Pastikan HP dan laptop di jaringan yang sama.");
    }
    throw new Error(err instanceof Error ? err.message : "Tidak dapat terhubung ke server SAMPAI.");
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupPublicStatus(baseUrl: string, code: string): Promise<{ results: PublicStatus[] }> {
  return postJson<{ results: PublicStatus[] }>(baseUrl, "/api/warga/status", { code: code.trim() });
}

export async function lookupPublicStatusByDigits(
  baseUrl: string,
  last4: string,
  kelurahan: string,
): Promise<{ results: PublicStatus[] }> {
  return postJson<{ results: PublicStatus[] }>(baseUrl, "/api/warga/status", { last4, kelurahan });
}

export async function submitPublicDispute(
  baseUrl: string,
  payload: { package_id: string; category: DisputeCategory; description: string; photo_data_url?: string | null },
): Promise<{ ticket: string }> {
  return postJson<{ ticket: string }>(baseUrl, "/api/warga/sanggah", payload);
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
  return postJson<ChatResponse>(baseUrl, "/api/ai/chat", { history }, 20_000);
}
