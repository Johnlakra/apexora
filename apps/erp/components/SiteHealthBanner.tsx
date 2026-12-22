"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import type { SiteHealth } from "@/lib/types";
import { Button } from "@/components/ui";

const SECTION_NAME: Record<string, string> = { testimonials: "Testimonials (reviews)", traveller_moments: "Traveller moments (photo gallery)", offers: "Special offers" };

/** Make a homepage section visible (or add it when missing), keeping every other section as it is. */
export async function showHomepageSection(pageId: number, type: string) {
  const pages = await api<any[]>("/v1/site/pages");
  const page = pages.find((p) => p.id === pageId);
  if (!page) throw new Error("Homepage not found");
  const has = page.sections.some((s: any) => s.type === type);
  const sections = has
    ? page.sections.map((s: any) => (s.type === type ? { ...s, is_visible: true } : s))
    : [...page.sections, { type, label: "", props: {}, is_visible: true }];
  await api(`/v1/site/pages/${pageId}/sections`, { method: "PUT", json: { sections: sections.map(({ type, label, props, is_visible }: any) => ({ type, label, props, is_visible })) } });
}

/**
 * R28: warns when published reviews can't show (homepage Testimonials section hidden/missing), uploads won't persist,
 * or the last website refresh failed — with a one-click fix where we can. Shown on Testimonials and Pages & sections.
 */
export default function SiteHealthBanner({ watch = ["testimonials"] }: { watch?: ("testimonials" | "traveller_moments" | "offers")[] }) {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const lock = useSubmitLock();
  const h = useQuery({ queryKey: ["site-health"], queryFn: () => api<SiteHealth>("/v1/site/health"), enabled: ability.can("list", "site_content"), staleTime: 30_000 });
  if (!h.data) return null;
  const canFix = ability.can("update", "site_content") && !!h.data.homepage.page_id;
  const sectionIssues = watch.filter((t) => (h.data.homepage.sections[t] ?? "missing") !== "visible");
  const other = h.data.warnings.filter((w) => !w.code.startsWith("TESTIMONIALS_SECTION_"));
  if (!sectionIssues.length && !other.length) return null;

  const fix = (type: string) => lock.run(async () => {
    await showHomepageSection(h.data.homepage.page_id!, type);
    qc.invalidateQueries({ queryKey: ["site-health"] }); qc.invalidateQueries({ queryKey: ["site-pages"] });
  }, { success: "Done — the homepage shows it within a minute" });

  return (
    <div role="status" className="mb-4 space-y-2">
      {sectionIssues.map((t) => {
        const state = h.data.homepage.sections[t] ?? "missing";
        return (
          <div key={t} className="flex flex-wrap items-center gap-3 rounded-[12px] border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <p className="min-w-[200px] flex-1">Your homepage <b>{SECTION_NAME[t]}</b> section is {state === "hidden" ? "hidden" : "not added yet"}, so visitors won&apos;t see it.</p>
            {canFix && <Button size="sm" variant="gold" loading={lock.pending} onClick={() => fix(t)}>{state === "hidden" ? "Show it" : "Add it"}</Button>}
          </div>
        );
      })}
      {other.map((w) => (
        <div key={w.code} className="flex items-center gap-3 rounded-[12px] border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0" /><p>{w.message}</p>
        </div>
      ))}
    </div>
  );
}
