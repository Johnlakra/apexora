import Link from "next/link";
import PageBackdrop from "@/components/PageBackdrop";

/** Navy page header used by listing pages (offers, reviews, fixed departures). */
export function PageHeader({ eyebrow, title, intro, backdrop = "/img/hero-backdrop-1193.webp", children }: {
  eyebrow: string; title: string; intro?: string; backdrop?: string; children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-night pb-14 pt-40 text-ivory">
      <PageBackdrop src={backdrop} position="center 60%" />
      <div className="wrap relative">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="mt-4 text-[clamp(48px,8vw,104px)]">{title}</h1>
        {intro && <p className="mt-5 max-w-2xl text-[18px] text-ivory/80">{intro}</p>}
        {children}
      </div>
    </section>
  );
}

/** A row of filter links styled as chips. The active one is gold; links keep filters shareable and work without JS. */
export function Chips({ label, items, active }: { label: string; items: { key: string; label: string; href: string }[]; active: string }) {
  if (items.length < 2) return null;
  return (
    <nav aria-label={label} className="mt-6">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.24em] text-soft">{label}</p>
      <ul className="flex flex-wrap gap-2">
        {items.map((c) => (
          <li key={c.key}>
            <Link href={c.href} aria-current={active === c.key ? "page" : undefined} scroll={false}
              className={`inline-flex min-h-[44px] items-center rounded-full border px-4 text-[14px] font-bold ${active === c.key ? "border-gold bg-gold text-night" : "border-gold2/30 text-gold2 hover:border-gold2"}`}>
              {c.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Friendly empty state with a next step, so no page is a dead end. */
export function EmptyState({ title, text, href = "/plan-my-trip", cta = "Plan my trip" }: { title: string; text: string; href?: string; cta?: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-[24px] bg-sand p-10 text-center">
      <h2 className="text-[36px]">{title}</h2>
      <p className="mt-3 text-muted">{text}</p>
      <Link href={href} className="btn btn-dark mt-6">{cta}</Link>
    </div>
  );
}
