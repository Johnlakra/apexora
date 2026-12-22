"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useSubmitLock } from "@/lib/useSubmitLock";
import Guard from "@/components/Guard";
import { Button, Card, Checkbox, Field, Input, PageHeader, Spinner } from "@/components/ui";

export default function Sets() {
  const qc = useQueryClient();
  const sets = useQuery({ queryKey: ["policy-sets"], queryFn: () => api("/v1/policy-sets") });
  const tpls = useQuery({ queryKey: ["tpl-all"], queryFn: () => api("/v1/policy-templates?page_size=500") });
  const [edit, setEdit] = useState<any>(null);
  const lock = useSubmitLock();
  if (sets.isLoading || tpls.isLoading) return <Spinner />;
  const save = async () => {
    const r = await lock.run(() => api(edit.id ? `/v1/policy-sets/${edit.id}` : "/v1/policy-sets", { method: edit.id ? "PUT" : "POST", json: { name: edit.name, description: edit.description, template_ids: edit.template_ids } }), { success: "Saved" });
    if (r !== undefined) { setEdit(null); qc.invalidateQueries({ queryKey: ["policy-sets"] }); }
  };
  return (
    <Guard module="policies">
      <PageHeader title="Policy sets" subtitle="A set = the policies printed on a package's PDF, in order." actions={<Button onClick={() => setEdit({ name: "", description: "", template_ids: [] })}>New set</Button>} />
      <div className="grid gap-4 lg:grid-cols-2">
        {sets.data.map((s: any) => (
          <Card key={s.id} title={s.name} action={<Button size="sm" variant="outline" onClick={() => setEdit({ ...s })}>Edit</Button>}>
            <ol className="list-decimal pl-5 text-[13px]">{s.template_ids.map((id: number) => <li key={id}>{tpls.data.items.find((t: any) => t.id === id)?.title} <span className="text-muted">({tpls.data.items.find((t: any) => t.id === id)?.name})</span></li>)}</ol>
          </Card>
        ))}
      </div>
      {edit && (
        <Card className="mt-6" title={edit.id ? `Edit ${edit.name}` : "New set"}>
          <Field label="Name"><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <p className="mb-2 mt-4 text-[12px] font-bold text-muted">Included policies (in tick order)</p>
          <div className="grid gap-1 sm:grid-cols-2">{tpls.data.items.map((t: any) => (
            <Checkbox key={t.id} label={`${t.title} (${t.name})`} checked={edit.template_ids.includes(t.id)}
              onChange={(v) => setEdit({ ...edit, template_ids: v ? [...edit.template_ids, t.id] : edit.template_ids.filter((x: number) => x !== t.id) })} />))}</div>
          <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={lock.pending} onClick={save}>Save set</Button></div>
        </Card>
      )}
    </Guard>
  );
}
