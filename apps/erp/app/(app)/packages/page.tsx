"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { formatINR } from "@apexora/shared";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { fmtDate, WEB_URL } from "@/lib/utils";
import Guard from "@/components/Guard";
import { Badge, Button, ErrorBox, Input, PageHeader, Pager, Select, Spinner, Table, Td, Th, Empty } from "@/components/ui";

function Packages() {
  const { ability } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ q: "", status: "", page: 1 });
  const { data, isLoading, error } = useQuery({ queryKey: ["packages", f], queryFn: () => api(`/v1/packages${qs({ ...f, page_size: 25 })}`) });
  return (
    <>
      <PageHeader title="Packages" subtitle="Everything here appears on the website once published."
        actions={ability.can("create", "packages") && <Link href="/packages/new"><Button><Plus className="h-4 w-4" />New package</Button></Link>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[240px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" placeholder="Search packages" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} /></div>
        <Select className="w-40" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })}>
          <option value="">Any status</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option></Select>
      </div>
      {isLoading ? <Spinner /> : error ? <ErrorBox error={error} /> : !data.items.length ? <Empty title="No packages yet">Create your first package.</Empty> : (
        <>
          <Table>
            <thead><tr><Th>Package</Th><Th>Destination</Th><Th>Duration</Th><Th>From</Th><Th>Status</Th><Th>Updated</Th><Th /></tr></thead>
            <tbody>{data.items.map((p: any) => (
              <tr key={p.id} className="cursor-pointer hover:bg-sand/40" onClick={() => router.push(`/packages/${p.id}`)}>
                <Td><div className="flex items-center gap-3">{p.card_url && <img src={p.card_url.startsWith("/") ? `${WEB_URL}${p.card_url}` : p.card_url} alt="" className="h-10 w-14 rounded-md object-cover" />}
                  <div><p className="font-bold text-navy">{p.title}{p.is_featured && <span className="ml-2 text-gold">★</span>}</p><p className="max-w-[360px] truncate text-[12px] text-muted">{p.route}</p></div></div></Td>
                <Td>{p.destination_name}</Td><Td>{p.nights}N / {p.days}D</Td><Td>{formatINR(p.starting_price_paise)}</Td>
                <Td><Badge tone={p.status}>{p.status}</Badge></Td><Td className="text-[12px] text-muted">{fmtDate(p.updated_at)}</Td>
                <Td onClick={(e) => e.stopPropagation()}>{p.status === "published" && <a className="text-[12px] font-bold text-gold hover:underline" href={`${WEB_URL}/packages/${p.slug}`} target="_blank" rel="noreferrer">View</a>}</Td>
              </tr>))}</tbody>
          </Table>
          <Pager page={data.page} pageSize={data.page_size} total={data.total} onPage={(p) => setF({ ...f, page: p })} />
        </>
      )}
    </>
  );
}
export default function Page() { return <Guard module="packages"><Packages /></Guard>; }
