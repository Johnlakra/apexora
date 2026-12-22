import type { Metadata } from "next";
import Image from "@/components/CmsImage";
import { notFound } from "next/navigation";
import { getDestination, getDestinations, prerenderSlugs } from "@/lib/api";
import PackageCard from "@/components/PackageCard";
import EnquiryForm from "@/components/EnquiryForm";
import { Faq } from "@/components/sections";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const revalidate = 300;
export const dynamicParams = true; // slugs not prerendered (new, or API down at build) render on demand
export async function generateStaticParams() { return prerenderSlugs(await getDestinations(), getDestination); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await getDestination((await params).slug);
  return d ? { title: d.seo_title ?? `${d.name} tour packages`, description: d.seo_description ?? d.tagline } : {};
}

export default async function DestinationPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getDestination((await params).slug);
  if (!d) notFound();
  return (
    <>
      <section className="relative flex min-h-[78svh] items-end overflow-hidden bg-night pb-16 pt-40 text-ivory">
        {d.hero_url && <Image src={d.hero_url} alt="" fill priority sizes="100vw" className="object-cover opacity-60" data-parallax />}
        <div className="absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent" />
        <div className="wrap relative">
          <p className="eyebrow">{d.is_international ? d.country : "India"}</p>
          <h1 className="mt-4 text-[clamp(60px,10vw,140px)] leading-[.9]">{d.name}</h1>
          <p className="mt-5 max-w-xl text-[19px] text-ivory/80">{d.tagline}</p>
          {d.best_months.length > 0 && <p className="mt-6 text-[14px] text-gold2">Best time: {d.best_months.map((m) => MONTHS[m - 1]).join(" · ")}</p>}
        </div>
      </section>
      {d.summary && <section className="wrap max-w-3xl py-16"><p className="font-serif text-[30px] leading-snug">{d.summary}</p></section>}
      <section className="wrap py-16">
        <h2 className="text-[52px]">{d.packages.length ? `${d.name} journeys` : `Plan your ${d.name} holiday`}</h2>
        {d.packages.length > 0 ? (
          <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-3">{d.packages.map((p, i) => <PackageCard key={p.slug} p={p} priority={i < 3} />)}</div>
        ) : (
          <div className="mt-8 max-w-2xl rounded-[26px] bg-white p-8 ring-1 ring-line">
            <p className="mb-6 text-muted">Our {d.name} itineraries are being finalised. Tell us your dates and we&apos;ll design one for you.</p>
            <EnquiryForm destinationSlug={d.slug} />
          </div>
        )}
      </section>
      <Faq items={d.faqs} />
    </>
  );
}
