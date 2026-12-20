"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SOURCE_LABELS } from "@apexora/shared";
import { api } from "@/lib/api";
import { Button, Dialog, Field, Input, Select, Textarea } from "@/components/ui";

export default function NewLeadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const pk = useQuery({ queryKey: ["pkg-options"], queryFn: () => api("/v1/packages?page_size=200"), enabled: open });
  return (
    <Dialog open={open} onClose={onClose} title="New lead">
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        try {
          const lead = await api("/v1/leads", { method: "POST", json: {
            customer: { name: f.name, phone: f.phone, email: f.email || null, city: f.city || null },
            source: f.source, package_id: f.package_id ? Number(f.package_id) : null, travel_month: f.travel_month || null,
            adults: Number(f.adults || 2), message: f.message || null } });
          toast.success(`Lead ${lead.code} created`); qc.invalidateQueries({ queryKey: ["leads"] }); onClose(); router.push(`/leads/${lead.id}`);
        } catch (x) { toast.error((x as Error).message); } finally { setBusy(false); }
      }}>
        <Field label="Customer name"><Input name="name" required /></Field>
        <Field label="Mobile"><Input name="phone" required placeholder="+91" /></Field>
        <Field label="Email"><Input name="email" type="email" /></Field>
        <Field label="City"><Input name="city" /></Field>
        <Field label="Source"><Select name="source" defaultValue="phone">{Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Package"><Select name="package_id" defaultValue=""><option value="">— Not decided —</option>{pk.data?.items.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field>
        <Field label="Travel month"><Input name="travel_month" type="month" /></Field>
        <Field label="Adults"><Input name="adults" type="number" min={1} defaultValue={2} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea name="message" /></Field>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy}>Create lead</Button></div>
      </form>
    </Dialog>
  );
}
