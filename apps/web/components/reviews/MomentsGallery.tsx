"use client";
import { useState } from "react";
import Image from "@/components/CmsImage";
import type { MomentPhoto } from "@/lib/types";
import Lightbox from "./Lightbox";

const caption = (p: MomentPhoto) => [p.name, p.trip].filter(Boolean).join(" — ");

/** "Traveller moments": masonry of trip photos from reviews, each opening the lightbox. */
export default function MomentsGallery({ photos }: { photos: MomentPhoto[] }) {
  const [index, setIndex] = useState<number | null>(null);
  return (
    <>
      <ul className="mt-12 columns-2 gap-3 md:columns-3 lg:columns-4">
        {photos.map((p, i) => (
          <li key={p.url + i} className="mb-3 break-inside-avoid">
            <button type="button" onClick={() => setIndex(i)} aria-label={`Open photo${caption(p) ? `: ${caption(p)}` : ""}`}
              className="group relative block w-full overflow-hidden rounded-[18px] bg-sand">
              {/* Height varies per tile for the masonry look; width/height only set the aspect for next/image. */}
              <Image src={p.url} alt={caption(p) || "Traveller photo"} width={600} height={i % 3 === 0 ? 800 : i % 3 === 1 ? 600 : 700}
                sizes="(max-width:768px) 50vw, 25vw" className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-105" />
              {caption(p) && (
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-night/80 to-transparent px-3 pb-3 pt-8 text-left text-[13px] text-ivory opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  {caption(p)}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <Lightbox photos={photos.map((p) => ({ url: p.url, caption: caption(p) }))} index={index} onIndex={setIndex} label="Traveller moments" />
    </>
  );
}
