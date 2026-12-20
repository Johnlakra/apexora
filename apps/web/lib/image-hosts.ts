// Hosts next/image may optimise. Shared by next.config.ts (remotePatterns) and CmsImage,
// so the allow-list and the runtime check can never drift apart.
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export const OPTIMIZED_IMAGE_HOSTS: ReadonlyArray<{ protocol: "http" | "https"; hostname: string }> = [
  { protocol: "http", hostname: "localhost" },
  { protocol: "https", hostname: "res.cloudinary.com" },
  { protocol: "https", hostname: new URL(api).hostname },
];

export function isOptimizedImageUrl(url: URL): boolean {
  const protocol = url.protocol.replace(":", "");
  return OPTIMIZED_IMAGE_HOSTS.some((h) => h.protocol === protocol && h.hostname === url.hostname);
}
