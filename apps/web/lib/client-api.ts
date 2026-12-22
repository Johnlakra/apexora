export const PUBLIC_API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

/** Error from the API, with the HTTP status (0 = network failure). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = "ApiError"; }
}

type PostInit = { headers?: Record<string, string>; signal?: AbortSignal };

export async function postJSON<T>(path: string, body: unknown, init: PostInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_API}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json", ...init.headers }, body: JSON.stringify(body), signal: init.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("We couldn't reach our server. Please check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = (data as any)?.detail;
    throw new ApiError(Array.isArray(d) ? d.map((x: any) => x.msg).join(", ") : d || "Something went wrong", res.status);
  }
  return data as T;
}

export function utm(): Record<string, string | undefined> {
  if (typeof window === "undefined") return {};
  const p = new URLSearchParams(window.location.search);
  const stored = JSON.parse(sessionStorage.getItem("apx_utm") || "{}");
  const fresh = { utm_source: p.get("utm_source"), utm_medium: p.get("utm_medium"), utm_campaign: p.get("utm_campaign") };
  const merged = { ...stored, ...Object.fromEntries(Object.entries(fresh).filter(([, v]) => v)) };
  try { sessionStorage.setItem("apx_utm", JSON.stringify(merged)); } catch {}
  return { ...merged, referrer_url: document.referrer || undefined, landing_url: window.location.href };
}
