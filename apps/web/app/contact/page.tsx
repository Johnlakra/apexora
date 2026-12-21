import { getSite } from "@/lib/api";
import EnquiryForm from "@/components/EnquiryForm";
import PageBackdrop from "@/components/PageBackdrop";
export const metadata = { title: "Contact" };
export default async function Contact() {
  const c = (await getSite())?.settings.contact;
  return (
    <section className="relative overflow-hidden bg-night pb-24 pt-40"><PageBackdrop src="/img/why-support-900.webp" /><div className="wrap relative grid gap-12 lg:grid-cols-2">
      <div className="text-ivory"><p className="eyebrow">Contact</p><h1 className="mt-4 text-[80px]">Talk to us</h1>
        <ul className="mt-8 space-y-3 text-[18px] text-ivory/85">
          {c?.phone && <li>Call <a className="text-gold2" href={`tel:${c.phone}`}>{c.phone}</a></li>}
          {c?.email && <li>Email <a className="text-gold2" href={`mailto:${c.email}`}>{c.email}</a></li>}
          {c?.address && <li>{c.address}</li>}{c?.hours && <li className="text-soft">{c.hours}</li>}
        </ul></div>
      <div className="rounded-[26px] bg-ivory p-8"><EnquiryForm /></div>
    </div></section>
  );
}
