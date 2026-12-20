import { getPage } from "@/lib/api";
import Sections from "@/components/sections";
import EnquiryForm from "@/components/EnquiryForm";
export async function generateMetadata() {
  const p = await getPage("char-dham-2027");
  return { title: p?.seo_title ?? "Char Dham Yatra 2027", description: p?.seo_description ?? "Register interest for Char Dham Yatra 2027 departures." };
}
export default async function CharDham() {
  const page = await getPage("char-dham-2027");
  return (
    <>
      {page && <Sections sections={page.sections} />}
      <section id="enquire" className="bg-sand py-20"><div className="wrap max-w-2xl">
        <h2 className="text-[48px]">Register your interest</h2>
        <p className="mt-2 text-muted">We&apos;ll call you as soon as official dates are announced.</p>
        <div className="mt-8 rounded-[26px] bg-ivory p-7"><EnquiryForm destinationSlug="char-dham" submitLabel="Register interest" /></div>
      </div></section>
    </>
  );
}
