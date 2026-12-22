"use client";
/** API client: access token in memory, refresh via httpOnly cookie, single-flight refresh queue (DOJ-FE pattern). */
export type Session = {
  access_token: string; expires_in: number; perm_version: number; superuser: boolean;
  user: { id: number; name: string; email: string; phone?: string | null; roles: { id: number; name: string }[] };
  permissions: Record<string, string>; scopes: Record<string, string>;
};

let accessToken: string | null = null;
let refreshing: Promise<Session | null> | null = null;
let onSession: (s: Session | null) => void = () => {};
export const setSessionListener = (fn: (s: Session | null) => void) => { onSession = fn; };
export const setAccessToken = (t: string | null) => { accessToken = t; };

export const OFFLINE = "No connection to the server — check your internet and try again.";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function refreshSession(): Promise<Session | null> {
  if (!refreshing) {
    refreshing = fetch("/backend/v1/auth/refresh", { method: "POST", credentials: "include" })
      .then(async (r) => (r.ok ? ((await r.json()) as Session) : null))
      .catch(() => null)
      .then((s) => { accessToken = s?.access_token ?? null; onSession(s); return s; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

function message(data: any, fallback: string) {
  const d = data?.detail;
  if (Array.isArray(d)) return d.map((x: any) => `${(x.loc ?? []).slice(-1)[0] ?? ""}: ${x.msg}`).join("; ");
  return typeof d === "string" ? d : fallback;
}

export type ApiInit = RequestInit & { json?: unknown; /** R25: one key per open form; the API returns the first result for a repeat. */ idempotencyKey?: string };

export async function api<T = any>(path: string, init: ApiInit = {}, retry = true): Promise<T> {
  const { json, idempotencyKey, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  let body = rest.body;
  if (json !== undefined) { headers.set("Content-Type", "application/json"); body = JSON.stringify(json); }
  let res: Response;
  try { res = await fetch(`/backend${path}`, { ...rest, headers, body, credentials: "include" }); }
  catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new ApiError(0, OFFLINE); // TypeError "Failed to fetch": no network, DNS, CORS or the server is down
  }
  if (res.status === 401 && retry && !path.startsWith("/v1/auth/")) {
    const s = await refreshSession();
    if (s) return api<T>(path, init, false);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("json") ? await res.json().catch(() => ({})) : await res.blob();
  if (!res.ok) throw new ApiError(res.status, message(data, fallbackMessage(res.status)));
  return data as T;
}

function fallbackMessage(status: number) {
  if (status === 403) return "You don't have permission to do that.";
  if (status === 404) return "Not found — it may have been deleted.";
  if (status === 409) return "Still saving the previous click — please wait a moment.";
  if (status === 413) return "That file is too big.";
  if (status >= 500) return "The server had a problem. Please try again in a minute.";
  return "Request failed";
}

/** R24: upload several files in one request (POST /v1/media/batch) with byte progress (fetch can't report upload progress). */
export type BatchResult = { items: import("./types").MediaOut[]; errors: import("./types").MediaUploadError[] };
export function uploadBatch(files: File[], opts: { tag?: string; onProgress?: (pct: number) => void } = {}, retry = true): Promise<BatchResult> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/backend/v1/media/batch${qs({ tag: opts.tag })}`);
    xhr.withCredentials = true;
    if (accessToken) xhr.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) opts.onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onerror = () => reject(new ApiError(0, OFFLINE));
    xhr.onload = async () => {
      if (xhr.status === 401 && retry) {
        const s = await refreshSession();
        if (s) return uploadBatch(files, opts, false).then(resolve, reject);
      }
      let data: any = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch { /* non-JSON error page */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data as BatchResult);
      else reject(new ApiError(xhr.status, message(data, fallbackMessage(xhr.status))));
    };
    xhr.send(fd);
  });
}

export const qs = (o: Record<string, unknown>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => {
    if (v === undefined || v === null || v === "") return;
    (Array.isArray(v) ? v : [v]).forEach((x) => p.append(k, String(x)));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
};
