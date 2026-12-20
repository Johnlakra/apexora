"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import Guard from "@/components/Guard";
import { Badge, Dialog, Input, PageHeader, Pager, Spinner, Table, Td, Th } from "@/components/ui";

export default function Audit() {
  const [page, setPage] = useState(1); const [module, setModule] = useState("");
  const [open, setOpen] = useState<any>(null);
  const logs = useQuery({ queryKey: ["audit", page, module], queryFn: () => api(`/v1/audit-logs${qs({ page, module })}`) });
  const users = useQuery({ queryKey: ["user-options"], queryFn: () => api("/v1/users/options") });
  const who = (id: number) => users.data?.find((u: any) => u.id === id)?.name ?? (id ? `#${id}` : "System / website");
  return (
    <Guard module="audit_log">
      <PageHeader title="Audit log" subtitle="Every change in the ERP — who, what and when." />
      <Input className="mb-4 max-w-xs" placeholder="Filter by module (e.g. packages)" value={module} onChange={(e) => { setModule(e.target.value); setPage(1); }} />
      {logs.isLoading ? <Spinner /> : (
        <><Table><thead><tr><Th>When</Th><Th>Who</Th><Th>Module</Th><Th>Action</Th><Th>Record</Th><Th>IP</Th></tr></thead>
          <tbody>{logs.data.items.map((l: any) => (
            <tr key={l.id} className="cursor-pointer hover:bg-sand/40" onClick={() => setOpen(l)}><Td className="text-muted">{fmtDate(l.at, true)}</Td><Td>{who(l.actor_user_id)}</Td>
              <Td><Badge>{l.module}</Badge></Td><Td className="font-bold">{l.action}</Td><Td>{l.entity} {l.entity_id}</Td><Td className="text-muted">{l.ip}</Td></tr>))}</tbody></Table>
          <Pager page={logs.data.page} pageSize={logs.data.page_size} total={logs.data.total} onPage={setPage} /></>
      )}
      <Dialog open={!!open} onClose={() => setOpen(null)} title="Change details" wide>
        {open && <div className="grid gap-3 md:grid-cols-2">
          <div><p className="mb-1 text-[12px] font-bold text-muted">Before</p><pre className="max-h-[60vh] overflow-auto rounded-[10px] bg-sand p-3 text-[11px]">{JSON.stringify(open.before, null, 2)}</pre></div>
          <div><p className="mb-1 text-[12px] font-bold text-muted">After</p><pre className="max-h-[60vh] overflow-auto rounded-[10px] bg-sand p-3 text-[11px]">{JSON.stringify(open.after, null, 2)}</pre></div></div>}
      </Dialog>
    </Guard>
  );
}
