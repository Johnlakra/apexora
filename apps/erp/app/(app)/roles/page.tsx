"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Guard from "@/components/Guard";
import { Badge, Button, Card, Input, PageHeader, Select, Spinner, Table, Td, Th } from "@/components/ui";

const ACTIONS = ["list", "view", "create", "update", "delete", "export", "publish", "assign"] as const;

export default function Roles() {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api("/v1/roles") });
  const modules = useQuery({ queryKey: ["modules"], queryFn: () => api("/v1/modules") });
  const [sel, setSel] = useState<number | null>(null);
  const detail = useQuery({ queryKey: ["role", sel], queryFn: () => api(`/v1/roles/${sel}`), enabled: !!sel });
  const [r, setR] = useState<any>(null);
  useEffect(() => { if (detail.data) setR(structuredClone(detail.data)); }, [detail.data]);
  useEffect(() => { if (!sel && roles.data?.length) setSel(roles.data[0].id); }, [roles.data, sel]);
  const can = ability.can("update", "roles");
  if (roles.isLoading || modules.isLoading) return <Spinner />;
  const row = (key: string) => r?.permissions.find((p: any) => p.module_key === key) ?? { module_key: key, scope: "all" };
  const setCell = (key: string, patch: any) => setR({ ...r, permissions: [...r.permissions.filter((p: any) => p.module_key !== key), { ...row(key), ...patch }] });
  async function save() {
    try { await api(`/v1/roles/${r.id}`, { method: "PUT", json: { name: r.name, description: r.description, permissions: r.permissions } }); toast.success("Permissions saved — users get them within a minute"); qc.invalidateQueries({ queryKey: ["role", sel] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function create() {
    const name = prompt("New role name (e.g. Operations, Accounts, B2B Agent)"); if (!name) return;
    try { const n = await api("/v1/roles", { method: "POST", json: { name, permissions: [] } }); qc.invalidateQueries({ queryKey: ["roles"] }); setSel(n.id); } catch (e) { toast.error((e as Error).message); }
  }
  return (
    <Guard module="roles">
      <PageHeader title="Roles & permissions" subtitle="What each role can see and do. ‘Own’ scope = only records assigned to that person."
        actions={ability.can("create", "roles") && <Button variant="outline" onClick={create}>New role</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">{roles.data.map((x: any) => (
        <button key={x.id} onClick={() => setSel(x.id)} className={`rounded-full px-4 py-1.5 text-[13px] font-bold ${sel === x.id ? "bg-navy text-ivory" : "bg-white ring-1 ring-line"}`}>{x.name}</button>))}</div>
      {r && (
        r.is_superuser ? <Card><p>The <b>Super Admin</b> role always has every permission.</p></Card> : (
          <Card title={<Input className="h-9 w-64 font-serif text-[18px]" value={r.name} disabled={!can || r.is_system} onChange={(e) => setR({ ...r, name: e.target.value })} />}
            action={can && <Button onClick={save}>Save permissions</Button>}>
            <Table>
              <thead><tr><Th>Module</Th>{ACTIONS.map((a) => <Th key={a} className="text-center">{a}</Th>)}<Th>Scope</Th></tr></thead>
              <tbody>{modules.data.map((m: any) => { const p = row(m.key); return (
                <tr key={m.key}><Td><p className="font-bold">{m.name}</p><p className="text-[11px] text-muted">{m.group}</p></Td>
                  {ACTIONS.map((a) => <Td key={a} className="text-center"><input type="checkbox" aria-label={`${m.name} ${a}`} disabled={!can} className="h-4 w-4 accent-[var(--color-navy)]"
                    checked={!!p[`can_${a}`]} onChange={(e) => setCell(m.key, { [`can_${a}`]: e.target.checked })} /></Td>)}
                  <Td>{m.supports_scope ? <Select className="h-8 w-24" disabled={!can} value={p.scope} onChange={(e) => setCell(m.key, { scope: e.target.value })}><option value="all">All</option><option value="own">Own</option></Select> : <Badge>all</Badge>}</Td></tr>); })}</tbody>
            </Table>
          </Card>
        )
      )}
    </Guard>
  );
}
