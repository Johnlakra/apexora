"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SOURCE_LABELS } from "@apexora/shared";
import { api } from "@/lib/api";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { usePackageOptions } from "@/lib/packageOptions";
import { Button, Chip, Dialog, Field, Input, Select, Textarea, useRequiredFields } from "@/components/ui";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** `initial` prefills name/phone (e.g. "Create lead for '98100…'" from an empty search). */
export default function NewLeadDialog({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: { name?: string; phone?: string } }) {
  const qc = useQueryClient();
  const router = useRouter();
  const lock = useSubmitLock();
  const [type, setType] = useState("b2c");
  const [dirty, setDirty] = useState(false);
  const req = useRequiredFields();
  const { reset } = req;
  useEffect(() => { if (open) { setDirty(false); reset(); } }, [open, reset]);
  const pk = usePackageOptions({}, open);
  return (
    <Dialog open={open} dirty={dirty} onClose={() => !lock.pending && onClose()} title="New lead">
      <form key={`${initial?.name ?? ""}|${initial?.phone ?? ""}`} className="grid gap-3 sm:grid-cols-2" noValidate onChange={(e) => {
        setDirty(true);
        const el = e.target as unknown as HTMLInputElement;
        if (el.name === "email") { if (!el.value.trim() || EMAIL_RE.test(el.value.trim())) req.touch("email", true); }
        else if (el.name) req.touch(el.name, el.value);
      }} onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        if (!req.check([
          { key: "name", value: f.name, message: "Please enter the customer's name" },
          { key: "phone", value: f.phone, message: "Please enter a mobile number" },
          { key: "email", ok: !f.email?.trim() || EMAIL_RE.test(f.email.trim()), message: "This doesn't look like an email address" },
        ])) return;
        const lead = await lock.run((key) => api("/v1/leads", { method: "POST", idempotencyKey: key, json: {
          customer: { name: f.name, phone: f.phone, email: f.email || null, city: f.city || null }, customer_type: type,
          source: f.source, package_id: f.package_id ? Number(f.package_id) : null, travel_month: f.travel_month || null,
          adults: Number(f.adults || 2), message: f.message || null } }), { success: (l: any) => `Lead ${l.code} created` });
        if (lead) { qc.invalidateQueries({ queryKey: ["leads"] }); setType("b2c"); setDirty(false); onClose(); router.push(`/leads/${lead.id}`); }
      }}>
        <div className="flex flex-wrap gap-2 sm:col-span-2" role="group" aria-label="Customer type">
          <Chip on={type === "b2c"} onClick={() => setType("b2c")}>Direct customer (B2C)</Chip>
          <Chip on={type === "b2b"} onClick={() => setType("b2b")}>Travel agent (B2B)</Chip>
        </div>
        <Field label="Customer name" required error={req.errors.name}><Input ref={req.reg("name")} name="name" aria-required aria-invalid={!!req.errors.name || undefined} defaultValue={initial?.name ?? ""} /></Field>
        <Field label="Mobile" required error={req.errors.phone}><Input ref={req.reg("phone")} name="phone" type="tel" inputMode="tel" aria-required aria-invalid={!!req.errors.phone || undefined} placeholder="+91" defaultValue={initial?.phone ?? ""} /></Field>
        <Field label="Email" error={req.errors.email}><Input ref={req.reg("email")} name="email" type="email" aria-invalid={!!req.errors.email || undefined} /></Field>
        <Field label="City"><Input name="city" /></Field>
        <Field label="Source"><Select name="source" defaultValue="phone">{Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Package"><Select name="package_id" defaultValue=""><option value="">— Not decided —</option>{pk.data?.filter((p) => p.status !== "archived").map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</Select></Field>
        <Field label="Travel month"><Input name="travel_month" type="month" /></Field>
        <Field label="Adults"><Input name="adults" type="number" min={1} defaultValue={2} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea name="message" /></Field>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" disabled={lock.pending} onClick={onClose}>Cancel</Button><Button loading={lock.pending}>{lock.pending ? "Creating…" : "Create lead"}</Button></div>
      </form>
    </Dialog>
  );
}
