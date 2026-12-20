"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate } from "@/lib/utils";
import Guard from "@/components/Guard";
import { Badge, Button, Checkbox, Dialog, Field, Input, PageHeader, Spinner, Table, Td, Th } from "@/components/ui";

export default function Users() {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const users = useQuery({ queryKey: ["users"], queryFn: () => api("/v1/users?page_size=200") });
  const roles = useQuery({ queryKey: ["roles"], queryFn: () => api("/v1/roles"), enabled: ability.can("list", "roles") });
  const [edit, setEdit] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const body: any = { name: edit.name, phone: edit.phone || null, role_ids: edit.role_ids, is_active: edit.is_active };
      if (edit.password) body.password = edit.password;
      if (edit.id) await api(`/v1/users/${edit.id}`, { method: "PUT", json: body });
      else await api("/v1/users", { method: "POST", json: { ...body, email: edit.email, password: edit.password } });
      toast.success("Saved"); setEdit(null); qc.invalidateQueries({ queryKey: ["users"] });
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  if (users.isLoading) return <Spinner />;
  return (
    <Guard module="users">
      <PageHeader title="Users" subtitle="Staff who can sign in to the ERP." actions={ability.can("create", "users") && <Button onClick={() => setEdit({ name: "", email: "", phone: "", password: "", role_ids: [], is_active: true })}><Plus className="h-4 w-4" />Add user</Button>} />
      <Table><thead><tr><Th>Name</Th><Th>Email</Th><Th>Roles</Th><Th>Status</Th><Th>Last sign-in</Th><Th /></tr></thead>
        <tbody>{users.data.items.map((u: any) => (
          <tr key={u.id}><Td className="font-bold">{u.name}</Td><Td>{u.email}</Td><Td>{u.roles.map((r: any) => <Badge key={r.id} className="mr-1">{r.name}</Badge>)}</Td>
            <Td>{u.is_active ? <Badge tone="published">Active</Badge> : <Badge tone="lost">Disabled</Badge>}</Td><Td className="text-muted">{fmtDate(u.last_login_at, true)}</Td>
            <Td>{ability.can("update", "users") && <Button size="sm" variant="outline" onClick={() => setEdit({ ...u, password: "", role_ids: u.roles.map((r: any) => r.id) })}>Edit</Button>}</Td></tr>))}</tbody></Table>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit?.name}` : "Add user"}>
        {edit && <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Field label="Name"><Input required value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" required disabled={!!edit.id} value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
          <Field label="Phone"><Input value={edit.phone ?? ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
          <Field label={edit.id ? "New password (leave blank to keep)" : "Password"} hint="min 8 characters"><Input type="password" required={!edit.id} minLength={8} autoComplete="new-password" value={edit.password} onChange={(e) => setEdit({ ...edit, password: e.target.value })} /></Field>
          {roles.data && <div><p className="mb-1 text-[12px] font-bold text-muted">Roles</p><div className="grid gap-1">{roles.data.map((r: any) => (
            <Checkbox key={r.id} label={`${r.name}${r.description ? ` — ${r.description}` : ""}`} checked={edit.role_ids.includes(r.id)}
              onChange={(c) => setEdit({ ...edit, role_ids: c ? [...edit.role_ids, r.id] : edit.role_ids.filter((x: number) => x !== r.id) })} />))}</div></div>}
          <Checkbox label="Active (can sign in)" checked={edit.is_active} onChange={(c) => setEdit({ ...edit, is_active: c })} />
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button loading={busy}>Save</Button></div>
        </form>}
      </Dialog>
    </Guard>
  );
}
