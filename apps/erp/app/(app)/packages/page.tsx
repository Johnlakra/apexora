"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileImage, MessageCircle, Plus, Search } from "lucide-react";
import { formatINR } from "@apexora/shared";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, WEB_URL } from "@/lib/utils";
import Guard from "@/components/Guard";
import { previewUrl } from "@/components/ImageField";
import { brochureBlocker, brochureLink, brochureMessage, canPreviewBrochure, useBrochurePreview, whatsappShare } from "@/components/packages/brochure";
import { offerState, PrivatePill } from "@/components/packages/OfferBrochureCards";
import { Badge, Button, Chip, ErrorBox, Input, PageHeader, Pager, Select, SkeletonRows, Table, Td, Th, Empty } from "@/components/ui";

const VIEWS = [
  { key: "all", label: "All", params: {} },
  { key: "website", label: "Website", params: { visibility: "public" } },
  { key: "custom", label: "Custom trips", params: { visibility: "private" } },
  { key: "offer", label: "On offer", params: { offer: "true" } },
] as const;
const EMPTY: Record<string, string> = {
  all: "Create your first package — start with the basics, then add stops, days and prices.",
  website: "No public packages yet. Create one and publish it to show it on the website.",
  custom: "Custom trips are private copies made for one customer. Open a lead and tap “Custom trip” to make one.",
  offer: "No offers running. Open a package › “Offer & brochure” to add a seasonal special.",
};

function BrochureButtons({ p }: { p: any }) {
  const link = brochureLink(p);
  const preview = useBrochurePreview();
  const { ability } = useAuth();
  if (!link && canPreviewBrochure(p) && ability.can("view", "packages")) return (
    <div className="flex gap-1">
      <Button size="sm" variant="outline" loading={preview.pendingId === p.id} onClick={() => preview.open(p)} title="Staff preview — opens a private link that works for 30 minutes">{preview.pendingId !== p.id && <FileImage className="h-4 w-4" />}Brochure</Button>
      <Button size="sm" variant="ghost" onClick={() => toast.message(brochureBlocker(p) ?? "Publish first to share")} title={brochureBlocker(p) ?? ""} aria-label={`Send ${p.title} brochure on WhatsApp — ${brochureBlocker(p) ?? ""}`} aria-disabled="true" className="opacity-50"><MessageCircle className="h-4 w-4" /></Button>
    </div>
  );
  if (!link) return <Button size="sm" variant="ghost" onClick={() => toast.message(brochureBlocker(p) ?? "No brochure yet")} title={brochureBlocker(p) ?? ""}><FileImage className="h-4 w-4" />Brochure</Button>;
  return (
    <div className="flex gap-1">
      <a href={link} target="_blank" rel="noreferrer"><Button size="sm" variant="outline"><FileImage className="h-4 w-4" />Brochure</Button></a>
      <a href={whatsappShare(brochureMessage(p.title, link))} target="_blank" rel="noreferrer" aria-label={`Send ${p.title} brochure on WhatsApp`}><Button size="sm" variant="ghost"><MessageCircle className="h-4 w-4" /></Button></a>
    </div>
  );
}

function Packages() {
  const { ability } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ q: "", status: "", page: 1, view: "all" as (typeof VIEWS)[number]["key"] });
  const [qDebounced, setQDebounced] = useState("");
  useEffect(() => { const t = setTimeout(() => setQDebounced(f.q), 300); return () => clearTimeout(t); }, [f.q]);
  const view = VIEWS.find((v) => v.key === f.view)!;
  const { data, isLoading, error } = useQuery({ queryKey: ["packages", { ...f, q: qDebounced }], queryFn: () => api(`/v1/packages${qs({ q: qDebounced, status: f.status, page: f.page, page_size: 25, ...view.params })}`) });
  const filtered = !!(f.q || f.status);
  return (
    <>
      <PageHeader title="Packages" subtitle="Public packages appear on the website once published. Custom trips stay private."
        actions={ability.can("create", "packages") && <Link href="/packages/new"><Button><Plus className="h-4 w-4" />New package</Button></Link>} />
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Show">
        {VIEWS.map((v) => <Chip key={v.key} role="tab" aria-selected={f.view === v.key} on={f.view === v.key} onClick={() => setF({ ...f, view: v.key, page: 1 })}>{v.label}</Chip>)}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" aria-label="Search packages" placeholder="Search packages" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} /></div>
        <Select className="w-full sm:w-40" aria-label="Status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })}>
          <option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></Select>
      </div>
      {isLoading ? <SkeletonRows /> : error ? <ErrorBox error={error} /> : !data.items.length ? (
        <Empty title={filtered ? "No packages match" : "Nothing here yet"}>{filtered ? "Try a different search or status." : EMPTY[f.view]}
          {!filtered && f.view !== "custom" && f.view !== "offer" && ability.can("create", "packages") && <div className="mt-3"><Link href="/packages/new"><Button><Plus className="h-4 w-4" />New package</Button></Link></div>}
          {!filtered && f.view === "custom" && <div className="mt-3"><Link href="/leads"><Button variant="outline">Go to leads</Button></Link></div>}</Empty>
      ) : (
        <>
          <Table>
            <thead><tr><Th>Package</Th><Th className="hidden md:table-cell">Destination</Th><Th className="hidden sm:table-cell">Duration</Th><Th>From</Th><Th>Status</Th><Th className="hidden lg:table-cell">Updated</Th><Th /></tr></thead>
            <tbody>{data.items.map((p: any) => {
              const offer = offerState(p);
              return (
                <tr key={p.id} className="cursor-pointer hover:bg-sand/40" onClick={() => router.push(`/packages/${p.id}`)}>
                  <Td><div className="flex items-center gap-3">{p.card_url && <img src={previewUrl(p.card_url, 160)} alt="" className="hidden h-10 w-14 rounded-md object-cover sm:block" />}
                    <div className="min-w-0"><Link href={`/packages/${p.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-navy hover:underline">{p.title}</Link>{p.is_featured && <span className="ml-2 text-gold" title="Featured">★</span>}
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {p.visibility === "private" && <PrivatePill />}
                        {offer && <Badge className={offer.cls}>{p.offer_label}{offer.label !== "Active" ? ` · ${offer.label.toLowerCase()}` : ""}</Badge>}
                      </div>
                      <p className="max-w-[360px] truncate text-[12px] text-muted">{p.route}</p></div></div></Td>
                  <Td className="hidden md:table-cell">{p.destination_name}</Td><Td className="hidden sm:table-cell">{p.nights}N / {p.days}D</Td>
                  <Td>{p.market_price_paise > p.starting_price_paise && <s className="block text-[11px] text-muted">{formatINR(p.market_price_paise)}</s>}{formatINR(p.starting_price_paise)}</Td>
                  <Td><Badge tone={p.status}>{p.status}</Badge></Td><Td className="hidden text-[12px] text-muted lg:table-cell">{fmtDate(p.updated_at)}</Td>
                  <Td onClick={(e) => e.stopPropagation()}><div className="flex items-center justify-end gap-2">
                    <BrochureButtons p={p} />
                    {p.status === "published" && p.visibility !== "private" && <a className="hidden text-[12px] font-bold text-gold hover:underline sm:inline" href={`${WEB_URL}/packages/${p.slug}`} target="_blank" rel="noreferrer">View</a>}
                  </div></Td>
                </tr>
              );
            })}</tbody>
          </Table>
          <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={(p) => setF({ ...f, page: p })} />
        </>
      )}
    </>
  );
}
export default function Page() { return <Guard module="packages"><Packages /></Guard>; }
