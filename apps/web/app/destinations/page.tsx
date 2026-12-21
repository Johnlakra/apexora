import type { Metadata } from "next";
import Image from "@/components/CmsImage";
import Link from "next/link";
import { getDestinations } from "@/lib/api";
import PageBackdrop from "@/components/PageBackdrop";

export const metadata: Metadata = { title: "Destinations", description: "International and India holidays by Apexora." };

export default async function Destinations({ searchParams }: { searchParams: Promise<{ region?: string }> }) {
  const { region } = await searchParams;
  const list = (await getDestinations(region === "international" || region === "domestic" ? region : undefined)) ?? [];
  return (
    <>
      <section className="relative overflow-hidden bg-night pb-16 pt-40 text-ivory"><PageBackdrop src="/img/hero-backdrop-1193.webp" position="center 60%" /><div className="wrap relative">
        <p className="eyebrow">Destinations</p>
        <h1 className="mt-4 text-[clamp(52px,8vw,110px)]">{region === "domestic" ? "Incredible India" : region === "international" ? "The world, handled" : "Where will you go next?"}</h1>
        <div className="mt-8 flex gap-2">
          {[["", "All"], ["international", "International"], ["domestic", "India"]].map(([k, l]) => (
            <Link key={k} href={k ? `/destinations?region=${k}` : "/destinations"} className={`rounded-full border px-5 py-2 text-[14px] font-bold ${((region ?? "") === k) ? "border-gold bg-gold text-night" : "border-gold2/30 text-gold2"}`}>{l}</Link>
          ))}
        </div>
      </div></section>
      <section className="wrap grid gap-6 py-16 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((d, i) => (
          <Link key={d.slug} href={`/destinations/${d.slug}`} className="card-lift group relative aspect-[4/5] overflow-hidden rounded-[24px]" data-reveal data-delay={(i % 3) * 0.06}>
            {d.card_url && <Image src={d.card_url} alt={d.name} fill sizes="(max-width:768px) 100vw, 33vw" className="object-cover transition-transform duration-[1.2s] group-hover:scale-105" />}
            <div className="absolute inset-0 bg-gradient-to-t from-night/90 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-7 text-ivory">
              <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-gold2">{d.is_international ? d.country : "India"}</p>
              <h2 className="mt-2 text-[40px]">{d.name}</h2><p className="text-ivory/75">{d.tagline}</p>
            </div>
          </Link>
        ))}
      </section>
    </>
  );
}
