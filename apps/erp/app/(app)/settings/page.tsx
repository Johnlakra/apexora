"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Guard from "@/components/Guard";
import { Button, Card, Checkbox, Field, Input, PageHeader, Spinner } from "@/components/ui";

const GROUPS: { key: string; title: string; fields: [string, string, string?][] }[] = [
  { key: "company", title: "Company", fields: [["name", "Company name"], ["legal_name", "Legal name"], ["tagline", "Tagline"], ["gstin", "GSTIN"], ["logo_url", "Logo URL"], ["mark_url", "Logo mark URL"]] },
  { key: "contact", title: "Contact (website footer, PDF, WhatsApp button)", fields: [["phone", "Phone"], ["whatsapp", "WhatsApp number", "+91…"], ["email", "Email"], ["address", "Office address"], ["city", "City"], ["hours", "Hours"], ["whatsapp_text", "Default WhatsApp message"]] },
  { key: "social", title: "Social links", fields: [["instagram", "Instagram URL"], ["facebook", "Facebook URL"], ["youtube", "YouTube URL"], ["linkedin", "LinkedIn URL"]] },
  { key: "pricing", title: "Pricing & quotes", fields: [["gst_percent", "GST % (confirm with your CA)", "number"], ["tcs_percent", "TCS % on international packages", "number"], ["quote_valid_days", "Quote valid for (days)", "number"]] },
  { key: "seo", title: "SEO defaults", fields: [["default_title", "Default page title"], ["default_description", "Default description"]] },
  { key: "analytics", title: "Analytics", fields: [["ga4_id", "Google Analytics 4 ID"], ["meta_pixel_id", "Meta Pixel ID"]] },
];

export default function Settings() {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const s = useQuery({ queryKey: ["settings"], queryFn: () => api("/v1/site/settings") });
  const users = useQuery({ queryKey: ["user-options"], queryFn: () => api("/v1/users/options") });
  const [v, setV] = useState<any>(null);
  useEffect(() => { if (s.data) setV(structuredClone(s.data)); }, [s.data]);
  if (!v) return <Spinner />;
  const can = ability.can("update", "settings");
  async function save(key: string) {
    try { await api(`/v1/site/settings/${key}`, { method: "PUT", json: { value: v[key] } }); toast.success("Saved"); qc.invalidateQueries({ queryKey: ["settings"] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  const la = v.lead_assignment;
  return (
    <Guard module="settings" action="view">
      <PageHeader title="Settings" subtitle="Company details used across the website, emails and itinerary PDFs." />
      <div className="grid gap-4 xl:grid-cols-2">
        {GROUPS.map((g) => (
          <Card key={g.key} title={g.title} action={can && <Button size="sm" onClick={() => save(g.key)}>Save</Button>}>
            <fieldset disabled={!can} className="grid gap-3 sm:grid-cols-2">
              {g.fields.map(([k, label, kind]) => (
                <Field key={k} label={label}><Input type={kind === "number" ? "number" : "text"} step="any" placeholder={kind && kind !== "number" ? kind : ""} value={v[g.key]?.[k] ?? ""}
                  onChange={(e) => setV({ ...v, [g.key]: { ...v[g.key], [k]: kind === "number" ? Number(e.target.value) : e.target.value } })} /></Field>))}
              {g.key === "pricing" && <Checkbox label="Show EMI on website (only after an EMI partner is signed)" checked={!!v.pricing.show_emi} onChange={(c) => setV({ ...v, pricing: { ...v.pricing, show_emi: c } })} />}
            </fieldset>
          </Card>
        ))}
        <Card title="Lead assignment (round robin)" action={can && <Button size="sm" onClick={() => save("lead_assignment")}>Save</Button>}>
          <p className="mb-3 text-[13px] text-muted">New website enquiries are assigned in turn to the people ticked here. Leave empty to keep them unassigned.</p>
          <fieldset disabled={!can} className="grid gap-2 sm:grid-cols-2">{(users.data ?? []).map((u: any) => (
            <Checkbox key={u.id} label={`${u.name} (${u.roles.map((r: any) => r.name).join(", ")})`} checked={la.user_ids.includes(u.id)}
              onChange={(c) => setV({ ...v, lead_assignment: { ...la, user_ids: c ? [...la.user_ids, u.id] : la.user_ids.filter((x: number) => x !== u.id) } })} />))}</fieldset>
        </Card>
      </div>
    </Guard>
  );
}
