import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { WEB_URL } from "@/lib/utils";
import { api } from "@/lib/api";
import type { PreviewTokenOut } from "@/lib/types";
import { previewUrl } from "@/components/ImageField";

type PkgLike = { id?: number | null; slug?: string | null; title?: string; status?: string; visibility?: string; brochure_mode?: string; brochure_url?: string | null; brochure_image?: string | null };

const uploadedImage = (p: PkgLike) => (p.brochure_mode === "uploaded" ? (p.brochure_image ?? p.brochure_url) : null) || null;

/**
 * The shareable brochure link (R29): the uploaded image when the package is in "upload my own" mode, else the
 * website's generated page — which only works for published, public packages. Drafts and private trips have no
 * shareable link: staff can still look at them with `useBrochurePreview` (a 30-minute preview link).
 */
export function brochureLink(p: PkgLike): string | null {
  const uploaded = uploadedImage(p);
  if (uploaded) return previewUrl(uploaded);
  if (p.visibility === "private" || !p.slug || p.status !== "published") return null;
  return `${WEB_URL}/brochure/${p.slug}`;
}

/** Draft or private package with a generated brochure: viewable by staff through a fresh preview token. */
export function canPreviewBrochure(p: PkgLike): boolean {
  return !brochureLink(p) && p.brochure_mode !== "uploaded" && !!p.id && !!p.slug && p.status !== "archived";
}

export const quoteBrochureLink = (token: string) => `${WEB_URL}/brochure/quote/${token}`;
export const previewBrochureLink = (slug: string, token: string) => `${WEB_URL}/brochure/${slug}?generated=1&preview=${encodeURIComponent(token)}`;

/** Why the brochure can't be shared yet, in plain words. */
export function brochureBlocker(p: PkgLike): string | null {
  if (brochureLink(p)) return null;
  if (p.brochure_mode === "uploaded") return "Upload your brochure image first.";
  if (p.status === "archived") return "This package is archived.";
  if (p.visibility === "private") return "Private trip — to share it, send the brochure from the customer's quote on the lead page.";
  if (!p.id || !p.slug) return "Save the package first.";
  return "Publish first to share.";
}

/**
 * Opens the generated brochure of a draft/private package for staff. A fresh token is fetched on every click (they
 * expire after 30 minutes, so never cached). The tab is opened synchronously in the click so pop-up blockers allow it,
 * then pointed at the preview once the token arrives.
 */
export function useBrochurePreview() {
  const [pendingId, setPendingId] = useState<number | null>(null);
  const busy = useRef(false);
  const open = useCallback(async (p: PkgLike) => {
    if (!p.id || busy.current) return;
    const win = window.open("about:blank", "_blank");
    if (!win) { toast.error("Your browser blocked the new tab — allow pop-ups for this site and try again."); return; }
    win.opener = null;
    busy.current = true; setPendingId(p.id);
    try {
      const t = await api<PreviewTokenOut>(`/v1/packages/${p.id}/preview-token`);
      win.location.href = previewBrochureLink(t.slug, t.token);
    } catch (e) {
      win.close();
      toast.error(`Couldn't open the preview: ${(e as Error)?.message ?? "please try again"}`);
    } finally { busy.current = false; setPendingId(null); }
  }, []);
  return { open, pendingId };
}

export const whatsappShare = (text: string, phone?: string | null) => {
  const digits = (phone ?? "").replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
};

export const brochureMessage = (title: string, link: string) => `Here is the ${title} brochure from Apexora Holidays: ${link}`;
