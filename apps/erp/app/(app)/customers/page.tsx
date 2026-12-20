"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { api, qs } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import Guard from "@/components/Guard";
import { ErrorBox, Input, PageHeader, Pager, Spinner, Table, Td, Th, Empty } from "@/components/ui";

export default function Customers() {
  const [q, setQ] = useState(""); const [page, setPage] = useState(1);
  const { data, isLoading, error } = useQuery({ queryKey: ["customers", q, page], queryFn: () => api(`/v1/customers${qs({ q, page })}`) });
  return (
    <Guard module="customers">
      <PageHeader title="Customers" subtitle="One record per person — repeat enquiries are matched by phone or email." />
      <div className="relative mb-4 max-w-md"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" /><Input className="pl-9" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></div>
      {isLoading ? <Spinner /> : error ? <ErrorBox error={error} /> : !data.items.length ? <Empty title="No customers yet" /> : (
        <><Table><thead><tr><Th>Name</Th><Th>Phone</Th><Th>Email</Th><Th>City</Th><Th>Since</Th><Th /></tr></thead>
          <tbody>{data.items.map((c: any) => (
            <tr key={c.id}><Td className="font-bold">{c.name}</Td><Td>{c.phone ?? "—"}</Td><Td>{c.email ?? "—"}</Td><Td>{c.city ?? "—"}</Td><Td className="text-muted">{fmtDate(c.created_at)}</Td>
              <Td><Link className="text-[12px] font-bold text-gold hover:underline" href={`/leads?q=${encodeURIComponent(c.phone ?? c.email ?? c.name)}`}>Leads →</Link></Td></tr>))}</tbody></Table>
          <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={setPage} /></>
      )}
    </Guard>
  );
}
