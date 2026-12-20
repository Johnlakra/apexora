import { getPage } from "@/lib/api";
import Sections from "@/components/sections";
export const metadata = { title: "About Apexora" };
export default async function About() {
  const page = await getPage("about");
  if (page) return <Sections sections={page.sections} />;
  return (
    <section className="bg-night pb-24 pt-40 text-ivory"><div className="wrap max-w-3xl">
      <p className="eyebrow">About</p><h1 className="mt-4 text-[80px]">Apexora Holidays</h1>
      <p className="mt-6 text-[19px] text-ivory/80">Add an &quot;about&quot; page in ERP › Website content to replace this text.</p>
    </div></section>
  );
}
