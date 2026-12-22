"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2, RefreshCw, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { WEB_URL } from "@/lib/utils";
import Guard from "@/components/Guard";
import ImageField from "@/components/ImageField";
import SiteHealthBanner from "@/components/SiteHealthBanner";
import { usePackageOptions } from "@/lib/packageOptions";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { Button, Card, Field, Input, PageHeader, Select, Spinner, Textarea, Badge } from "@/components/ui";

const LABELS: Record<string, string> = { hero: "Hero", destination_rail: "Destination gallery", signature_journeys: "Featured packages", assurance: "Assurance strip",
  spotlight: "Spotlight band", statement: "Statement", why_us: "Why us", testimonials: "Testimonials (reviews)", founder_note: "Founder note", cta: "Enquiry CTA", rich_text: "Rich text", faq: "FAQs", stats: "Stats",
  offers: "Special offers", traveller_moments: "Traveller moments (photo gallery)" };
/** What fills each auto section — shown in the editor so nobody wonders where the content comes from. */
const AUTO_NOTE: Record<string, string> = {
  offers: "Shows packages with an active offer (set the Offer on a package). Hides itself when no offer is running.",
  traveller_moments: "Shows trip photos from published reviews (Website › Testimonials › Trip photos).",
  testimonials: "Shows published reviews from Website › Testimonials.",
};
const COMMON = ["eyebrow", "title", "subtitle", "text"];

export default function Website() {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const pages = useQuery({ queryKey: ["site-pages"], queryFn: () => api("/v1/site/pages") });
  const types = useQuery({ queryKey: ["section-types"], queryFn: () => api("/v1/site/section-types") });
  const pkgs = usePackageOptions({ status: "published", visibility: "public" });
  const [pageId, setPageId] = useState<number | null>(null);
  const [sections, setSections] = useState<any[]>([]);
  const [open, setOpen] = useState<number | null>(0);
  const [dirty, setDirty] = useState(false);
  const lock = useSubmitLock();
  const publish = useSubmitLock();
  const page = pages.data?.find((p: any) => p.id === pageId) ?? pages.data?.[0];
  useEffect(() => { if (page) { setPageId(page.id); setSections(page.sections.map((s: any) => ({ ...s }))); setDirty(false); } }, [page?.id, pages.data]); // eslint-disable-line
  const canEdit = ability.can("update", "site_content");
  const upd = (i: number, patch: any) => { setSections((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x))); setDirty(true); };
  const prop = (i: number, k: string, v: any) => upd(i, { props: { ...sections[i].props, [k]: v } });
  const move = (i: number, d: number) => { const n = [...sections]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); setSections(n); setDirty(true); setOpen(i + d); };

  async function save() {
    const r = await lock.run(() => api(`/v1/site/pages/${page.id}/sections`, { method: "PUT", json: { sections: sections.map(({ type, label, props, is_visible }) => ({ type, label, props, is_visible })) } }),
      { success: "Saved — the website refreshes within a minute" });
    if (r !== undefined) { setDirty(false); qc.invalidateQueries({ queryKey: ["site-pages"] }); qc.invalidateQueries({ queryKey: ["site-health"] }); }
  }
  async function newPage() {
    const slug = prompt("New page URL slug (e.g. about, policy-terms, policy-privacy)"); if (!slug) return;
    try { const p = await api("/v1/site/pages", { method: "POST", json: { slug, title: slug.replace(/-/g, " ") } }); qc.invalidateQueries({ queryKey: ["site-pages"] }); setPageId(p.id); }
    catch (e) { toast.error((e as Error).message); }
  }
  if (pages.isLoading) return <Spinner />;
  const url = page ? `${WEB_URL}${page.slug === "home" ? "/" : page.slug.startsWith("policy-") ? `/policies/${page.slug.slice(7)}` : `/${page.slug}`}` : WEB_URL;

  return (
    <Guard module="site_content">
      <PageHeader title="Pages & sections" subtitle="Reorder, hide and edit the blocks of each website page. Packages, destinations and testimonials fill in automatically."
        actions={<>
          <a href={url} target="_blank" rel="noreferrer"><Button variant="outline"><ExternalLink className="h-4 w-4" />Preview</Button></a>
          {ability.can("publish", "site_content") && <Button variant="outline" loading={publish.pending} onClick={() => publish.run(() => api("/v1/site/publish", { method: "POST" }), { success: (r: any) => r.detail ?? "Website refresh requested" })}>{!publish.pending && <RefreshCw className="h-4 w-4" />}Refresh website</Button>}
          {canEdit && <Button loading={lock.pending} disabled={!dirty} onClick={save}>{lock.pending ? "Saving…" : dirty ? "Save changes" : "Saved"}</Button>}
        </>} />
      <SiteHealthBanner watch={["testimonials", "traveller_moments", "offers"]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {pages.data.map((p: any) => <button key={p.id} onClick={() => setPageId(p.id)} className={`rounded-full px-4 py-1.5 text-[13px] font-bold ${p.id === page?.id ? "bg-navy text-ivory" : "bg-white ring-1 ring-line"}`}>/{p.slug}</button>)}
        {ability.can("create", "site_content") && <Button size="sm" variant="ghost" onClick={newPage}><Plus className="h-4 w-4" />Page</Button>}
      </div>
      <div className="space-y-2">
        {sections.map((s, i) => (
          <Card key={i} className={s.is_visible ? "" : "opacity-60"}>
            <div className="flex flex-wrap items-center gap-2">
              <button className="flex-1 text-left" onClick={() => setOpen(open === i ? null : i)}>
                <span className="font-serif text-[20px] text-navy">{s.label || LABELS[s.type] || s.type}</span>
                <Badge className="ml-2">{LABELS[s.type] ?? s.type}</Badge>{!s.is_visible && <Badge className="ml-1">hidden</Badge>}
                <span className="ml-2 text-[12px] text-muted">{s.props?.title}</span>
              </button>
              {canEdit && <>
                <Button size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => upd(i, { is_visible: !s.is_visible })} aria-label="Toggle visibility">{s.is_visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</Button>
                <Button size="icon" variant="ghost" onClick={() => { if (confirm("Remove this section?")) { setSections(sections.filter((_, j) => j !== i)); setDirty(true); } }} aria-label="Remove"><Trash2 className="h-4 w-4 text-red-600" /></Button>
              </>}
            </div>
            {open === i && (
              <fieldset disabled={!canEdit} className="mt-4 grid gap-3 md:grid-cols-2">
                {AUTO_NOTE[s.type] && <p className="rounded-[10px] bg-sand/60 p-3 text-[13px] text-navy md:col-span-2">{AUTO_NOTE[s.type]}</p>}
                <Field label="Internal label"><Input value={s.label ?? ""} onChange={(e) => upd(i, { label: e.target.value })} /></Field>
                {COMMON.map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)} className={k === "text" || k === "subtitle" ? "md:col-span-2" : ""}>
                  {k === "text" || k === "subtitle" ? <Textarea rows={2} value={s.props?.[k] ?? ""} onChange={(e) => prop(i, k, e.target.value)} /> : <Input value={s.props?.[k] ?? ""} onChange={(e) => prop(i, k, e.target.value)} />}</Field>)}
                {["hero", "spotlight", "cta"].includes(s.type) && <div className="md:col-span-2"><ImageField label="Background image" value={s.props?.image_url} onChange={(v) => prop(i, "image_url", v)} /></div>}
                {s.type === "hero" && <Field label="Background video URL (optional, under 3 MB)" className="md:col-span-2"><Input value={s.props?.video_url ?? ""} onChange={(e) => prop(i, "video_url", e.target.value || null)} /></Field>}
                {["hero"].includes(s.type) && ["primary_cta", "secondary_cta"].map((k) => (
                  <div key={k} className="grid grid-cols-2 gap-2"><Field label={`${k === "primary_cta" ? "Main" : "Second"} button text`}><Input value={s.props?.[k]?.label ?? ""} onChange={(e) => prop(i, k, { ...(s.props?.[k] ?? {}), label: e.target.value })} /></Field>
                    <Field label="Link"><Input value={s.props?.[k]?.href ?? ""} onChange={(e) => prop(i, k, { ...(s.props?.[k] ?? {}), href: e.target.value })} /></Field></div>))}
                {["spotlight", "cta"].includes(s.type) && <div className="grid grid-cols-2 gap-2"><Field label="Button text"><Input value={s.props?.cta?.label ?? ""} onChange={(e) => prop(i, "cta", { ...(s.props?.cta ?? {}), label: e.target.value })} /></Field>
                  <Field label="Button link"><Input value={s.props?.cta?.href ?? ""} onChange={(e) => prop(i, "cta", { ...(s.props?.cta ?? {}), href: e.target.value })} /></Field></div>}
                {s.type === "destination_rail" && <Field label="Show"><Select value={s.props?.region ?? ""} onChange={(e) => prop(i, "region", e.target.value || null)}><option value="">International + India</option><option value="international">International only</option><option value="domestic">India only</option></Select></Field>}
                {s.type === "signature_journeys" && (
                  <div className="md:col-span-2"><p className="mb-1 text-[12px] font-bold text-muted">Packages to feature (in order) — leave empty to show packages marked “featured”</p>
                    <div className="flex flex-wrap gap-1.5">{pkgs.data?.map((p) => { const on = (s.props?.package_slugs ?? []).includes(p.slug);
                      return <button type="button" key={p.slug} onClick={() => prop(i, "package_slugs", on ? s.props.package_slugs.filter((x: string) => x !== p.slug) : [...(s.props?.package_slugs ?? []), p.slug])}
                        className={`rounded-full px-3 py-1 text-[12px] font-bold ${on ? "bg-navy text-ivory" : "bg-sand"}`}>{on ? `${(s.props.package_slugs.indexOf(p.slug) + 1)}. ` : ""}{p.title}</button>; })}</div></div>)}
                {["offers", "traveller_moments"].includes(s.type) && <Field label={s.type === "offers" ? "How many packages to show" : "How many photos to show"} hint="(leave empty for the default)">
                  <Input type="number" min={1} max={s.type === "offers" ? 12 : 48} value={s.props?.limit ?? ""} onChange={(e) => prop(i, "limit", e.target.value ? Number(e.target.value) : null)} /></Field>}
                {s.type === "rich_text" && <Field label="Content (HTML)" className="md:col-span-2"><Textarea rows={8} value={s.props?.html ?? ""} onChange={(e) => prop(i, "html", e.target.value)} /></Field>}
                {["assurance", "why_us"].includes(s.type) && (
                  <div className="md:col-span-2"><p className="mb-1 text-[12px] font-bold text-muted">Items</p>
                    {(s.props?.items ?? []).map((it: any, k: number) => (
                      <div key={k} className="mb-2 grid gap-2 rounded-[10px] border border-line p-2 md:grid-cols-[1fr_2fr_auto]">
                        <Input placeholder="Title" value={it.title ?? ""} onChange={(e) => prop(i, "items", s.props.items.map((x: any, j: number) => (j === k ? { ...x, title: e.target.value } : x)))} />
                        <Input placeholder="Text" value={it.text ?? ""} onChange={(e) => prop(i, "items", s.props.items.map((x: any, j: number) => (j === k ? { ...x, text: e.target.value } : x)))} />
                        <Button size="icon" variant="ghost" onClick={() => prop(i, "items", s.props.items.filter((_: any, j: number) => j !== k))} aria-label="Remove item"><Trash2 className="h-4 w-4" /></Button>
                        {s.type === "why_us" && <div className="md:col-span-3"><ImageField value={it.image_url} onChange={(v) => prop(i, "items", s.props.items.map((x: any, j: number) => (j === k ? { ...x, image_url: v } : x)))} /></div>}
                      </div>))}
                    <Button size="sm" variant="outline" onClick={() => prop(i, "items", [...(s.props?.items ?? []), { title: "", text: "" }])}><Plus className="h-4 w-4" />Add item</Button></div>)}
              </fieldset>
            )}
          </Card>
        ))}
      </div>
      {canEdit && (
        <div className="mt-4 flex items-center gap-2">
          <Select className="w-64" defaultValue="" onChange={(e) => { if (!e.target.value) return; setSections([...sections, { type: e.target.value, label: "", props: {}, is_visible: true }]); setOpen(sections.length); setDirty(true); e.target.value = ""; }}>
            <option value="">+ Add a section…</option>{types.data?.map((t: string) => <option key={t} value={t}>{LABELS[t] ?? t}</option>)}</Select>
        </div>
      )}
    </Guard>
  );
}
