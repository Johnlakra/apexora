"use client";
import { usePathname } from "next/navigation";

export function waLink(number?: string, text?: string) {
  const n = (number ?? "").replace(/\D/g, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(text ?? "Hi Apexora!")}`;
}

export default function WhatsAppFloat({ number, text }: { number?: string; text?: string }) {
  const path = usePathname();
  if (!number || path.startsWith("/print") || path.startsWith("/brochure")) return null;
  return (
    <a href={waLink(number, text)} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp"
      className="apx-wa fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_30px_rgba(0,0,0,.25)] transition-transform hover:scale-105">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden><path d="M20.5 3.5A11.8 11.8 0 0 0 1.9 17.7L.3 23.7l6.2-1.6a11.8 11.8 0 0 0 5.6 1.4h.1A11.8 11.8 0 0 0 20.5 3.5ZM12.2 21.4a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4a9.8 9.8 0 1 1 8.3 4.6Zm5.4-7.3c-.3-.2-1.8-.9-2-1s-.5-.1-.7.1-.8 1-1 1.2-.4.2-.7.1a8 8 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6a.5.5 0 0 0 0-.5L9.2 6.7c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c0-.1-.3-.2-.6-.3Z"/></svg>
    </a>
  );
}
