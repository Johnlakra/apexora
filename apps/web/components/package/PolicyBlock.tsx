import type { Policy } from "@/lib/types";

const SHOW = ["visa", "payment", "hold", "cancellation", "terms"];

export default function PolicyBlock({ policies }: { policies: Policy[] }) {
  const list = policies.filter((p) => SHOW.includes(p.kind));
  if (!list.length) return null;
  return (
    <section className="bg-sand py-20">
      <div className="wrap">
        <p className="eyebrow">Before you book</p>
        <h2 className="mt-3 text-[48px]">Payments, cancellations & terms</h2>
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {list.map((p, i) => (
            <details key={i} className="group rounded-[20px] bg-ivory p-6 ring-1 ring-line" open={p.kind !== "terms"}>
              <summary className="flex cursor-pointer list-none items-center justify-between font-serif text-[26px]">{p.title}<span className="text-gold group-open:rotate-45">+</span></summary>
              {p.body && <div className="mt-3 text-[15px] text-muted [&_p]:mb-2" dangerouslySetInnerHTML={{ __html: p.body }} />}
              {p.rows && <table className="mt-4 w-full text-[15px]"><tbody>{p.rows.map((r, j) => (
                <tr key={j} className="border-t border-line"><td className="py-2.5 pr-4 text-muted">{r.label}</td><td className="py-2.5 text-right font-bold">{r.value}</td></tr>))}</tbody></table>}
              {p.bullets && <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] text-muted">{p.bullets.map((b, j) => <li key={j}>{b}</li>)}</ol>}
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
