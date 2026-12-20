import Link from "next/link";
import type { SiteData } from "@/lib/types";

export default function Footer({ site }: { site: SiteData | null }) {
  const c = site?.settings.contact;
  const s = site?.settings.social ?? {};
  return (
    <footer className="bg-night text-ivory/80 print:hidden">
      <div className="wrap grid gap-12 py-20 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <p className="font-serif text-4xl text-ivory">Apexora <span className="text-gold2">Holidays</span></p>
          <p className="mt-4 max-w-sm text-[15px]">{site?.settings.company.tagline}</p>
          {site?.settings.company.gstin && <p className="mt-4 text-xs tracking-wider text-soft">GSTIN {site.settings.company.gstin}</p>}
        </div>
        {site?.navigation.map((r) => (
          <div key={r.key}>
            <p className="eyebrow mb-4">{r.name}</p>
            <ul className="space-y-2 text-[15px]">
              {r.destinations.slice(0, 8).map((d) => <li key={d.slug}><Link className="hover:text-gold2" href={`/destinations/${d.slug}`}>{d.name}</Link></li>)}
            </ul>
          </div>
        ))}
        <div>
          <p className="eyebrow mb-4">Talk to us</p>
          <ul className="space-y-2 text-[15px]">
            {c?.phone && <li><a className="hover:text-gold2" href={`tel:${c.phone}`}>{c.phone}</a></li>}
            {c?.email && <li><a className="hover:text-gold2" href={`mailto:${c.email}`}>{c.email}</a></li>}
            {c?.address && <li className="text-soft">{c.address}</li>}
            {c?.hours && <li className="text-soft">{c.hours}</li>}
            <li className="flex gap-4 pt-2">
              {Object.entries(s).filter(([, v]) => v).map(([k, v]) => <a key={k} href={v} className="capitalize hover:text-gold2" target="_blank" rel="noreferrer">{k}</a>)}
            </li>
          </ul>
        </div>
      </div>
      <div className="wrap flex flex-col gap-3 border-t border-gold2/10 py-6 text-[13px] text-soft md:flex-row md:justify-between">
        <p>© {new Date().getFullYear()} Apexora Holidays. All rights reserved.</p>
        <p className="flex gap-5"><Link href="/policies/terms">Terms</Link><Link href="/policies/privacy">Privacy</Link><Link href="/contact">Contact</Link></p>
      </div>
    </footer>
  );
}
