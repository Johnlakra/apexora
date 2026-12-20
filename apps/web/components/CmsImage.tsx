import Image, { type ImageProps } from "next/image";
import { resolveCmsImageSrc } from "@/lib/image-hosts";

type Props = Omit<ImageProps, "src"> & { src: string; fallbackSrc?: string };

/**
 * next/image for URLs that come from the ERP/CMS. Staff can paste any image link, and an
 * unlisted host makes next/image throw and take the whole page down. Instead
 * (see resolveCmsImageSrc):
 * - local paths and allow-listed public hosts are optimised as usual;
 * - local paths with a query string, loopback/private hosts (dev API media) and any other
 *   http(s) URL are served as-is (`unoptimized`);
 * - protocol-relative `//host/x` is treated as `https://host/x`;
 * - anything unusable falls back to `fallbackSrc` if given, otherwise renders nothing.
 */
export default function CmsImage({ src, fallbackSrc, unoptimized, ...rest }: Props) {
  const resolved = resolveCmsImageSrc(src) ?? (fallbackSrc ? resolveCmsImageSrc(fallbackSrc) : null);
  if (!resolved) return null;
  return <Image {...rest} src={resolved.src} unoptimized={unoptimized || resolved.unoptimized} />;
}
