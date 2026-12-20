import { notFound } from "next/navigation";
import { getPage } from "@/lib/api";
import Sections from "@/components/sections";
export default async function Policy({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await getPage(`policy-${slug}`);
  if (!page) notFound();
  return <div className="pt-28"><Sections sections={page.sections} /></div>;
}
