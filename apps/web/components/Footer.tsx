import Link from "next/link";
import type { SiteData } from "@/lib/types";

/** Footer in the prototype's style: four columns, a giant "Apexora" wordmark and a legal line.
    All content still comes from ERP settings (contact, social, company) and the destination menu. */
export default function Footer({ site }: { site: SiteData | null }) {
  const c = site?.settings.contact;
  const s = site?.settings.social ?? {};
  const company = site?.settings.company;
  const head = "mb-3 block text-[13px] font-bold tracking-[0.08em] text-gold2";
  const link = "block py-[3px] transition-colors hover:text-ivory";
  return (
    <footer className="overflow-hidden bg-night pt-[clamp(60px,8vw,100px)] pb-7 text-soft print:hidden">
      <div className="wrap">
        <div className="grid grid-cols-2 gap-7 text-[15px] md:grid-cols-4">
          <div>
            <b className={head}>Explore</b>
            <Link className={link} href="/destinations">Destinations</Link>
            <Link className={link} href="/fixed-departures">Group tours</Link>
            <Link className={link} href="/offers">Special offers</Link>
            <Link className={link} href="/reviews">Reviews</Link>
            <Link className={link} href="/char-dham-2027">Char Dham 2027</Link>
            <Link className={link} href="/plan-my-trip">Plan my trip</Link>
            <Link className={link} href="/about">About Apexora</Link>
            <Link className={link} href="/contact">Contact</Link>
          </div>
          {site?.navigation.map((r) => (
            <div key={r.key}>
              <b className={head}>{r.name}</b>
              {r.destinations.slice(0, 8).map((d) => <Link key={d.slug} className={link} href={`/destinations/${d.slug}`}>{d.name}</Link>)}
            </div>
          ))}
          <div>
            <b className={head}>Talk to us</b>
            {c?.phone && <a className={link} href={`tel:${c.phone}`}>{c.phone}</a>}
            {c?.email && <a className={link} href={`mailto:${c.email}`}>{c.email}</a>}
            {c?.address && <span className="block py-[3px]">{c.address}</span>}
            {c?.hours && <span className="block py-[3px]">{c.hours}</span>}
            <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {Object.entries(s).filter(([, v]) => v).map(([k, v]) => (
                <a key={k} href={v as string} className="capitalize transition-colors hover:text-ivory" target="_blank" rel="noreferrer">{k}</a>
              ))}
            </span>
          </div>
        </div>

        <p className="apx-word" aria-hidden data-reveal>Apexora</p>

        <div className="flex flex-wrap justify-between gap-3 border-t border-gold2/15 pt-[18px] text-[13px]">
          <span>© {new Date().getFullYear()} Apexora Holidays{company?.gstin ? ` · GSTIN ${company.gstin}` : ""}</span>
          <span>{company?.tagline || "Aspire to create memorable experiences."}</span>
          <span className="flex gap-5">
            <Link className="hover:text-ivory" href="/policies/terms">Terms</Link>
            <Link className="hover:text-ivory" href="/policies/privacy">Privacy</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
