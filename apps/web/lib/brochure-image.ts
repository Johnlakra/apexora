import { resolveCmsImageSrc } from "./image-hosts";
import type { BrochureFormat } from "./brochure";

// Must be one of next.config's deviceSizes (Next defaults) and the allowed quality (Next 16 default: 75).
const WIDTH: Record<BrochureFormat, number> = { post: 1080, story: 1080, a4: 1920 };
const QUALITY = 75;

/**
 * Hero image URL for the brochure. Allow-listed hosts (Cloudinary, the production API) go through
 * /_next/image, which makes them same-origin — so the PNG/JPG export can read the pixels without
 * any CORS dependency — and sizes them for the canvas. Local /img files are already same-origin.
 * Anything else is used as-is and needs CORS headers (the <img> uses crossOrigin="anonymous").
 */
export function brochureImageSrc(src: string | null | undefined, format: BrochureFormat): string | null {
  const r = resolveCmsImageSrc(src);
  if (!r) return null;
  if (r.unoptimized) return r.src;
  return `/_next/image?url=${encodeURIComponent(r.src)}&w=${WIDTH[format]}&q=${QUALITY}`;
}
