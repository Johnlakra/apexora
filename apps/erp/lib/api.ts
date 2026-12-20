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

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  let body = init.body;
  if (init.json !== undefined) { headers.set("Content-Type", "application/json"); body = JSON.stringify(init.json); }
  const res = await fetch(`/backend${path}`, { ...init, headers, body, credentials: "include" });
  if (res.status === 401 && retry && !path.startsWith("/v1/auth/")) {
    const s = await refreshSession();
    if (s) return api<T>(path, init, false);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  const data = ct.includes("json") ? await res.json().catch(() => ({})) : await res.blob();
  if (!res.ok) throw new ApiError(res.status, message(data, res.status === 403 ? "You don't have permission to do that." : "Request failed"));
  return data as T;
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
