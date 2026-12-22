"use client";
import { Card, Field, Input, Select, Textarea } from "@/components/ui";
import { WEB_URL } from "@/lib/utils";
import type { TabProps } from "./shared";

type Props = TabProps & { policySets: { id: number; name: string }[] };

export default function PoliciesSeoTab({ p, set, policySets }: Props) {
  return (
    <Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Policy set" hint="payment, cancellation, T&C used on the site and PDF"><Select value={p.policy_set_id ?? ""} onChange={(e) => set({ policy_set_id: e.target.value ? Number(e.target.value) : null })}>
          <option value="">None</option>{policySets.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <Field label="Web address" hint={`(${WEB_URL.replace(/^https?:\/\//, "")}/packages/…)`}><Input value={p.slug ?? ""} onChange={(e) => set({ slug: e.target.value })} /></Field>
        <Field label="Google title" hint="(the blue link in search results)"><Input value={p.seo_title ?? ""} onChange={(e) => set({ seo_title: e.target.value })} /></Field>
        <Field label="Sort order"><Input type="number" value={p.sort_order} onChange={(e) => set({ sort_order: Number(e.target.value) })} /></Field>
        <Field label="Google description" hint="(the grey text under it)" className="md:col-span-2"><Textarea value={p.seo_description ?? ""} onChange={(e) => set({ seo_description: e.target.value })} /></Field>
      </div>
    </Card>
  );
}
