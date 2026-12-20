import type { Metadata } from "next";
import { getPage } from "@/lib/api";
import Sections from "@/components/sections";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPage("home");
  return { title: { absolute: page?.seo_title ?? "Apexora Holidays — Premium international & India holidays" }, description: page?.seo_description };
}

export default async function Home() {
  const page = await getPage("home");
  if (!page) return <div className="wrap py-48 text-center"><h1 className="text-5xl">Apexora Holidays</h1><p className="mt-4 text-muted">The website is waking up — please refresh in a few seconds.</p></div>;
  return <Sections sections={page.sections} />;
}
