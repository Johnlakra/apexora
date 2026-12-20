// Hosts next/image may optimise. Shared by next.config.ts (remotePatterns) and CmsImage,
// so the allow-list and the runtime check can never drift apart.
//
// Loopback/private hosts are never optimised: Next refuses to proxy upstreams that resolve to
// private IPs (unless images.dangerouslyAllowLocalIP, which we deliberately keep off), so those
// URLs — e.g. dev API media at http://localhost:8000/media/... — are served as-is instead.

/** True for localhost, *.localhost, 0/8, 127/8, 10/8, 172.16/12, 192.168/16, 169.254/16, ::1, fc00::/7, fe80::/10. */
export function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost")) return true;
  if (h === "::1" || h === "::" || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h)) return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!v4) return false;
  const [a, b] = [Number(v4[1]), Number(v4[2])];
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

function apiHostname(): string | null {
  // `||` (not `??`) so an empty NEXT_PUBLIC_API_URL falls back too; never throw at module load.
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  try {
    const host = new URL(api).hostname;
    return host && !isPrivateHost(host) ? host : null;
  } catch {
    return null;
  }
}

const API_HOST = apiHostname();

export const OPTIMIZED_IMAGE_HOSTS: ReadonlyArray<{ protocol: "http" | "https"; hostname: string }> = [
  { protocol: "https", hostname: "res.cloudinary.com" },
  ...(API_HOST && API_HOST !== "res.cloudinary.com" ? [{ protocol: "https" as const, hostname: API_HOST }] : []),
];

export function isOptimizedImageUrl(url: URL): boolean {
  if (isPrivateHost(url.hostname)) return false;
  const protocol = url.protocol.replace(":", "");
  return OPTIMIZED_IMAGE_HOSTS.some((h) => h.protocol === protocol && h.hostname === url.hostname);
}

/**
 * Decide how a CMS-supplied image URL is rendered:
 * - `/local/path` → optimised; with a query string → unoptimized (Next's default localPatterns reject `?`);
 * - `//host/x` or `/\host/x` (protocol-relative) → treated as `https://host/x`, then checked like any URL;
 * - http(s) URL → optimised only for allow-listed, non-private hosts, otherwise unoptimized;
 * - anything else (empty, `data:`, `javascript:`, bare `www.site.com/x.png`) → null (render nothing).
 */
export function resolveCmsImageSrc(src: string | null | undefined): { src: string; unoptimized: boolean } | null {
  const s = (src ?? "").trim();
  if (!s) return null;
  const protocolRelative = /^[/\\]{2}/.test(s);
  if (s.startsWith("/") && !protocolRelative) return { src: s, unoptimized: s.includes("?") };

  let url: URL;
  try {
    url = protocolRelative ? new URL(s, "https://invalid.local") : new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname || url.hostname === "invalid.local") return null;
  return { src: url.href, unoptimized: !isOptimizedImageUrl(url) };
}
