"use client";
import { useState } from "react";
import Image from "@/components/CmsImage";
import Lightbox from "./Lightbox";

const MAX_THUMBS = 4;

/** A review's trip photos as a row of thumbnails; tapping one opens the lightbox. */
export default function PhotoStrip({ photos, caption }: { photos: string[]; caption?: string }) {
  const [index, setIndex] = useState<number | null>(null);
  if (!photos.length) return null;
  const shown = photos.slice(0, MAX_THUMBS);
  const extra = photos.length - shown.length;
  return (
    <>
      <ul className="mt-5 grid grid-cols-4 gap-2" aria-label="Trip photos">
        {shown.map((url, i) => (
          <li key={url + i}>
            <button type="button" onClick={() => setIndex(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`}
              className="relative block aspect-square w-full overflow-hidden rounded-xl bg-sand">
              <Image src={url} alt="" fill sizes="96px" className="object-cover transition-transform duration-500 hover:scale-105" />
              {i === shown.length - 1 && extra > 0 && (
                <span className="absolute inset-0 grid place-items-center bg-night/60 text-[15px] font-bold text-ivory">+{extra}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <Lightbox photos={photos.map((url) => ({ url, caption }))} index={index} onIndex={setIndex} label="Trip photos" />
    </>
  );
}
