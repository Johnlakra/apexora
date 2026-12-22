import Image from "@/components/CmsImage";

/**
 * Full-bleed photo for a full-screen hero. The frame is a little taller than the section
 * (see .apx-photo) so the scroll drift (data-parallax) never uncovers an edge, and the
 * photo always covers the whole screen, cropped around `focus` (a CSS object-position).
 */
export default function HeroPhoto({ src, focus = "center 45%", opacity = 0.6, priority = true }:
  { src?: string | null; focus?: string; opacity?: number; priority?: boolean }) {
  if (!src) return null;
  return (
    <div className="apx-photo" aria-hidden data-parallax>
      <Image src={src} alt="" fill priority={priority} sizes="100vw" className="object-cover" style={{ objectPosition: focus, opacity }} />
    </div>
  );
}
