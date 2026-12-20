"use client";
import { use } from "react";
import Guard from "@/components/Guard";
import PackageEditor from "@/components/packages/PackageEditor";
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const isNew = id === "new";
  return <Guard module="packages" action={isNew ? "create" : "view"}><PackageEditor id={isNew ? null : Number(id)} /></Guard>;
}
