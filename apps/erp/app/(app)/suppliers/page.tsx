"use client";
import { useQuery } from "@tanstack/react-query";
import { Download, Mail, MessageCircle, Phone } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import ResourcePage from "@/components/ResourcePage";
import { SUPPLIER_TYPES, supplierTypeLabel, waLink } from "@/components/crm/suppliers";
import { Badge, Button } from "@/components/ui";

export default function Page() {
  const { ability } = useAuth();
  const exporting = useSubmitLock();
  const lib = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200"), enabled: ability.can("list", "suppliers") });
  const dests: string[] = [...new Set<string>((lib.data?.items ?? []).map((d: any) => d.name))].sort((a, b) => a.localeCompare(b));

  const exportCsv = () => exporting.run(async () => {
    const blob = await api<Blob>("/v1/suppliers/export");
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "apexora-suppliers.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });

  return (
    <ResourcePage title="Suppliers" singular="Supplier" endpoint="/v1/suppliers" module="suppliers"
      subtitle="Your DMCs, hotels, transporters and visa agents — with their contacts, in one place instead of Excel."
      emptyText="Add the DMCs and hotels you ask for rates. Then, on any lead, tap “Ask for rates” to WhatsApp several of them at once."
      actions={ability.can("export", "suppliers") && <Button variant="outline" loading={exporting.pending} onClick={exportCsv}>{!exporting.pending && <Download className="h-4 w-4" />}Export CSV</Button>}
      params={[
        { param: "type", label: "Type", options: SUPPLIER_TYPES },
        { param: "destination", label: "Destination", options: dests.map((d) => ({ value: d, label: d })) },
        { param: "is_active", label: "Status", options: [{ value: "true", label: "Active only" }, { value: "false", label: "Inactive only" }] },
      ]}
      rowActions={(r) => <>
        {r.phone && <a href={`tel:${r.phone}`} aria-label={`Call ${r.name}`}><Button size="icon" variant="ghost"><Phone className="h-4 w-4" /></Button></a>}
        {(r.whatsapp || r.phone) && <a href={waLink(r.whatsapp || r.phone, `Hi ${r.contact_name || r.name}, this is Apexora Holidays.`)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r.name}`}><Button size="icon" variant="ghost"><MessageCircle className="h-4 w-4 text-green-700" /></Button></a>}
        {r.email && <a href={`mailto:${r.email}`} aria-label={`Email ${r.name}`} className="hidden sm:inline"><Button size="icon" variant="ghost"><Mail className="h-4 w-4" /></Button></a>}
      </>}
      columns={[
        { key: "name", label: "Supplier", render: (r) => <><p className="font-bold text-navy">{r.name}{!r.is_active && <Badge className="ml-2">inactive</Badge>}</p><p className="text-[12px] text-muted">{[r.contact_name, r.phone].filter(Boolean).join(" · ")}</p></> },
        { key: "type", label: "Type", render: (r) => supplierTypeLabel(r.type) },
        { key: "destinations", label: "Destinations", className: "hidden md:table-cell", render: (r) => <div className="flex max-w-[260px] flex-wrap gap-1">{(r.destinations ?? []).map((d: string) => <Badge key={d}>{d}</Badge>)}</div> },
        { key: "rating", label: "Rating", className: "hidden sm:table-cell", render: (r) => r.rating ? <span className="text-gold" aria-label={`${r.rating} stars`}>{"★".repeat(r.rating)}</span> : "—" },
      ]}
      fields={[
        { key: "name", label: "Company name", required: true },
        { key: "type", label: "Type", type: "select", required: true, default: "dmc", options: SUPPLIER_TYPES },
        { key: "destinations", label: "Destinations they cover", type: "chips", placeholder: "Bali, Thailand…", hint: "(press Enter after each)", full: true },
        { key: "contact_name", label: "Contact person" },
        { key: "phone", label: "Phone", type: "tel", placeholder: "+91…" },
        { key: "whatsapp", label: "WhatsApp", type: "tel", placeholder: "Leave empty if same as phone" },
        { key: "email", label: "Email", type: "email" },
        { key: "gstin", label: "GSTIN" },
        { key: "payment_terms", label: "Payment terms", placeholder: "50% advance, balance 15 days before travel" },
        { key: "rating", label: "Your rating", type: "stars", default: null },
        { key: "is_active", label: "Active (show in “Ask for rates”)", type: "checkbox", default: true },
        { key: "notes", label: "Notes", type: "textarea" },
      ]}
      fromForm={(f) => { const { created_at, updated_at, ...rest } = f; return { ...rest, rating: f.rating ? Number(f.rating) : null }; }} />
  );
}
