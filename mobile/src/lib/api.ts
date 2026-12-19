import type {
  AiCheckStatus,
  AppUser,
  Package,
  PackageAction,
  DisputeCategory,
  PublicStatus,
  ServerStatus,
  Snapshot,
} from "../types";

export class ApiError extends Error {
  status: number;
  isNetwork: boolean;

  constructor(message: string, status = 0, isNetwork = false) {
    super(message);
    this.status = status;
    this.isNetwork = isNetwork;
  }
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT";
    token?: string | null;
    body?: unknown;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const contentType = res.headers.get("content-type") ?? "";
    const text = await res.text();
    let data: Record<string, unknown> = {};
    let isJson = false;
    if (text) {
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object") {
          data = parsed as Record<string, unknown>;
          isJson = true;
        }
      } catch {
        isJson = false;
      }
    }
    if (!res.ok) {
      const msg =
        (typeof data.error === "string" && data.error) ||
        (typeof data.reason === "string" && data.reason) ||
        `Server menolak permintaan (${res.status}).`;
      throw new ApiError(msg, res.status, false);
    }
    if (!isJson) {
      throw new ApiError(
        `Respons dari ${baseUrl} bukan JSON API (${contentType || "tanpa tipe konten"}). Pastikan memakai alamat server SAMPAI di port 3005 (bukan port Expo 8081).`,
        res.status,
        false,
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const isAbort = err instanceof Error && err.name === "AbortError";
    throw new ApiError(
      isAbort
        ? "Koneksi ke server melebihi batas waktu. Periksa jaringan atau alamat server."
        : "Tidak dapat terhubung ke server SAMPAI. Periksa jaringan Wi-Fi atau alamat server.",
      0,
      true,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchServerStatus(baseUrl: string): Promise<ServerStatus> {
  const data = await requestJson<Record<string, unknown>>(baseUrl, "/api/status", { timeoutMs: 8_000 });
  if (typeof data.mysql !== "boolean") {
    throw new ApiError(
      `Alamat ${baseUrl} bukan API SAMPAI yang valid. Gunakan port 3005 (misalnya http://192.168.1.11:3005).`,
      200,
      false,
    );
  }
  return data as unknown as ServerStatus;
}

export async function loginRequest(
  baseUrl: string,
  email: string,
  password: string,
): Promise<{ token: string; user: AppUser }> {
  return requestJson<{ token: string; user: AppUser }>(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email: email.trim(), password },
  });
}

export async function fetchMe(baseUrl: string, token: string): Promise<{ user: AppUser }> {
  return requestJson<{ user: AppUser }>(baseUrl, "/api/auth/me", { token });
}

export async function fetchSnapshotSince(
  baseUrl: string,
  token: string,
  since: number,
): Promise<{ version: number; full: boolean; data: Snapshot; settings?: { delivery_radius_m: number } }> {
  return requestJson<{ version: number; full: boolean; data: Snapshot; settings?: { delivery_radius_m: number } }>(
    baseUrl,
    `/api/data?since=${Math.max(0, Math.floor(since))}`,
    { token, timeoutMs: 25_000 },
  );
}

export async function sendPackageAction(
  baseUrl: string,
  token: string,
  action: PackageAction,
): Promise<{ ok: true; pkg: Package }> {
  return requestJson<{ ok: true; pkg: Package }>(baseUrl, "/api/paket/aksi", {
    method: "POST",
    token,
    body: action,
    timeoutMs: 25_000,
  });
}

export async function triggerPhotoCheck(
  baseUrl: string,
  token: string,
  packageId: string,
): Promise<{ status: AiCheckStatus; note: string | null; source: "gemini" | "aturan" }> {
  return requestJson<{ status: AiCheckStatus; note: string | null; source: "gemini" | "aturan" }>(
    baseUrl,
    "/api/paket/cek-foto",
    {
      method: "POST",
      token,
      body: { package_id: packageId },
      timeoutMs: 25_000,
    },
  );
}

export interface MobileLocationInput {
  lat: number;
  lng: number;
  alamat_teks: string;
  patokan: string;
  sumber_lokasi: "gps" | "pencarian" | "geser_peta";
  akurasi_meter: number | null;
  dikonfirmasi: boolean;
}

export async function fetchLocationFilledIds(
  baseUrl: string,
  token: string,
): Promise<{ ids: string[] }> {
  return requestJson<{ ids: string[] }>(baseUrl, "/api/paket/lokasi", {
    method: "GET",
    token,
    timeoutMs: 15_000,
  });
}

export async function saveRecipientLocation(
  baseUrl: string,
  token: string,
  packageId: string,
  lokasi: MobileLocationInput,
): Promise<{ ok: true; location: Record<string, unknown> }> {
  return requestJson<{ ok: true; location: Record<string, unknown> }>(
    baseUrl,
    "/api/paket/lokasi",
    {
      method: "PUT",
      token,
      body: { package_id: packageId, lokasi },
      timeoutMs: 20_000,
    },
  );
}

export async function lookupPublicStatus(
  baseUrl: string,
  code: string,
): Promise<{ results: PublicStatus[] }> {
  return requestJson<{ results: PublicStatus[] }>(baseUrl, "/api/warga/status", {
    method: "POST",
    body: { code: code.trim() },
    timeoutMs: 12_000,
  });
}

export async function submitPublicDispute(
  baseUrl: string,
  payload: {
    package_id: string;
    category: DisputeCategory;
    description: string;
    photo_data_url?: string | null;
  },
): Promise<{ ticket: string }> {
  return requestJson<{ ticket: string }>(baseUrl, "/api/warga/sanggah", {
    method: "POST",
    body: payload,
    timeoutMs: 15_000,
  });
}
