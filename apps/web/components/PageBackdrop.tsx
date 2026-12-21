import Image from "@/components/CmsImage";

/** Soft photo behind a navy page header. The parent section needs `relative overflow-hidden`;
    its content sits above via `relative`. Purely decorative. */
export default function PageBackdrop({ src, position = "center" }: { src: string; position?: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <Image src={src} alt="" fill priority sizes="100vw" className="object-cover opacity-35" style={{ objectPosition: position }} />
      <div className="absolute inset-0 bg-gradient-to-b from-night/70 via-night/60 to-night" />
    </div>
  );
}
