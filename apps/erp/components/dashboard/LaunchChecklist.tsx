"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronRight, Circle } from "lucide-react";
import { api } from "@/lib/api";
import { fetchPackageOptions } from "@/lib/packageOptions";
import { useAuth } from "@/lib/auth";
import type { Ability } from "@/lib/ability";
import { Card } from "@/components/ui";

export type CheckItem = { key: string; label: string; done: boolean; href: string; fix: string };

const filled = (v: unknown) => typeof v === "string" ? v.trim().length > 0 : !!v;
const POLICY_KINDS = [["payment", "payment terms"], ["cancellation", "cancellation policy"], ["terms", "terms & conditions"]] as const;
export const MIN_TESTIMONIALS = 3;
export const MIN_PACKAGES_PER_DESTINATION = 2;

/** Pure: build the checklist from what the endpoints returned (undefined = not allowed to see → item skipped). */
/** `packages` = published public packages as `{ destination_name }` rows. */
export function buildChecklist({ settings, testimonials, policies, packages }: { settings?: any; testimonials?: any[]; policies?: any[]; packages?: { destination_name?: string | null }[] }): CheckItem[] {
  const items: CheckItem[] = [];
  if (settings) {
    const c = settings.company ?? {}; const ct = settings.contact ?? {}; const so = settings.social ?? {};
    const s = (key: string, label: string, done: boolean, fix: string) => items.push({ key, label, done, href: "/settings", fix });
    s("logo", "Company logo", filled(c.logo_url), "Add your logo in Settings › Company");
    s("legal", "Legal company name", filled(c.legal_name), "Add the registered name in Settings › Company");
    s("phone", "Phone number", filled(ct.phone), "Add a phone number in Settings › Contact");
    s("whatsapp", "WhatsApp number", filled(ct.whatsapp), "Add your WhatsApp number in Settings › Contact");
    s("address", "Office address", filled(ct.address), "Add the office address in Settings › Contact");
    s("email", "Email address", filled(ct.email), "Add an email in Settings › Contact");
    s("social", "Social media links", ["instagram", "facebook", "youtube", "linkedin"].some((k) => filled(so[k])), "Add at least your Instagram link in Settings › Social");
  }
  if (testimonials) {
    const n = testimonials.filter((t) => t.is_published && (t.photos?.length ?? 0) > 0).length;
    items.push({ key: "reviews", label: `${MIN_TESTIMONIALS}+ published reviews with trip photos (${n} now)`, done: n >= MIN_TESTIMONIALS, href: "/testimonials", fix: `Add ${Math.max(0, MIN_TESTIMONIALS - n)} more review${MIN_TESTIMONIALS - n === 1 ? "" : "s"} with trip photos` });
  }
  if (policies) {
    const missing = POLICY_KINDS.filter(([k]) => !policies.some((p) => p.kind === k && (filled(p.body) || (p.rows?.length ?? 0) > 0 || (p.bullets?.length ?? 0) > 0))).map(([, l]) => l);
    items.push({ key: "policies", label: "Payment, cancellation and T&C filled in", done: !missing.length, href: "/policies", fix: `Fill in: ${missing.join(", ")}` });
  }
  if (packages) {
    const by = new Map<string, number>();
    packages.forEach((p) => by.set(p.destination_name ?? "Other", (by.get(p.destination_name ?? "Other") ?? 0) + 1));
    const thin = [...by.entries()].filter(([, n]) => n < MIN_PACKAGES_PER_DESTINATION).map(([d]) => d);
    items.push({ key: "packages", label: by.size ? `${MIN_PACKAGES_PER_DESTINATION}+ published packages for every destination you sell` : "Publish your packages", done: by.size > 0 && !thin.length, href: "/packages",
      fix: by.size ? `Add one more published package for: ${thin.join(", ")}` : "Publish at least two packages per destination" });
  }
  return items;
}

const canSee = (a: Ability, m: string, action: "list" | "view" = "list") => a.can(action, m);

/** R33 dashboard card for SATTE (19–21 Jan 2027): what's still missing before the site looks launch-ready. */
export function LaunchChecklist({ className }: { className?: string }) {
  const { ability } = useAuth();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api("/v1/site/settings"), enabled: canSee(ability, "settings", "view") });
  const testimonials = useQuery({ queryKey: ["/v1/testimonials", "checklist"], queryFn: () => api("/v1/testimonials?page_size=500"), enabled: canSee(ability, "site_content") });
  const policies = useQuery({ queryKey: ["/v1/policy-templates", "checklist"], queryFn: () => api("/v1/policy-templates?page_size=500"), enabled: canSee(ability, "policies") });
  const packages = useQuery({ queryKey: ["packages", "options", "checklist"], queryFn: () => fetchPackageOptions({ status: "published", visibility: "public" }), enabled: canSee(ability, "packages") });
  const dests = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200"), enabled: canSee(ability, "packages") && canSee(ability, "destinations") });
  const all = [settings, testimonials, policies, packages];
  if (!all.some((q) => q.fetchStatus !== "idle" || q.data)) return null; // nothing this role can check
  if (all.some((q) => q.isLoading)) return <Card title="Ready for launch" className={className}><p className="text-[13px] text-muted">Checking…</p></Card>;
  const destName = (id: number) => dests.data?.items?.find((d: any) => d.id === id)?.name ?? `Destination #${id}`;
  const items = buildChecklist({ settings: settings.data, testimonials: testimonials.data?.items, policies: policies.data?.items,
    packages: packages.data?.map((p) => ({ destination_name: destName(p.destination_id) })) });
  if (!items.length) return null;
  const done = items.filter((i) => i.done).length;
  const pct = Math.round((done / items.length) * 100);
  return (
    <Card title="Ready for launch" className={className} action={<span className="text-[13px] font-bold text-navy">{done} of {items.length} done</span>}>
      <p className="mb-2 text-[13px] text-muted">Get the website looking complete before SATTE (19–21 Jan 2027). Tap anything unticked to fix it.</p>
      <div className="mb-3 h-2 overflow-hidden rounded-full bg-sand" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Launch checklist progress">
        <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct}%` }} /></div>
      <ul className="divide-y divide-line">{[...items].sort((a, b) => Number(a.done) - Number(b.done)).map((i) => (
        <li key={i.key}>{i.done ? (
          <p className="flex items-center gap-3 py-2 text-[13px] text-muted"><CheckCircle2 className="h-5 w-5 shrink-0 text-green-700" /><span className="line-through decoration-muted/40">{i.label}</span></p>
        ) : (
          <Link href={i.href} className="flex items-center gap-3 rounded-[8px] py-2 text-[13px] hover:bg-sand/50">
            <Circle className="h-5 w-5 shrink-0 text-gold" />
            <span className="min-w-0 flex-1"><b className="text-navy">{i.label}</b><span className="block text-[12px] text-muted">{i.fix}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
          </Link>
        )}</li>))}</ul>
    </Card>
  );
}
