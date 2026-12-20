import Image, { type ImageProps } from "next/image";
import { isOptimizedImageUrl } from "@/lib/image-hosts";

type Props = Omit<ImageProps, "src"> & { src: string };

/**
 * next/image for URLs that come from the ERP/CMS. Staff can paste any image link, and an
 * unlisted host makes next/image throw and take the whole page down. Instead:
 * - local paths and allow-listed hosts are optimised as usual;
 * - any other http(s) URL is served as-is (`unoptimized`);
 * - anything unparseable renders nothing.
 */
export default function CmsImage({ src, ...rest }: Props) {
  if (src.startsWith("/")) return <Image src={src} {...rest} />;

  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  return <Image {...rest} src={src} unoptimized={rest.unoptimized || !isOptimizedImageUrl(url)} />;
}
