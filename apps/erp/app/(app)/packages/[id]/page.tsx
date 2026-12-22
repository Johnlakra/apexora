"use client";
import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import Guard from "@/components/Guard";
import PackageEditor from "@/components/packages/PackageEditor";
import { SkeletonRows } from "@/components/ui";

function Editor({ id }: { id: string }) {
  const lead = useSearchParams().get("lead");
  return <PackageEditor id={id === "new" ? null : Number(id)} leadId={lead ? Number(lead) : null} />;
}
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Guard module="packages" action={id === "new" ? "create" : "view"}><Suspense fallback={<SkeletonRows rows={6} />}><Editor id={id} /></Suspense></Guard>;
}
