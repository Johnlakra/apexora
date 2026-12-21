import QRCode from "qrcode";
import { formatINR } from "@apexora/shared";
import PrintMap from "./PrintMap";

type Q = any;
const Label = ({ children }: { children: React.ReactNode }) => <p className="print-label">{children}</p>;
const MEALS = ["B", "L", "D"] as const;

function Page({ children, dark = false, title }: { children: React.ReactNode; dark?: boolean; title?: string }) {
  // Dark pages are full A4 sheets; light pages are sections that flow across sheets.
  return (
    <section className={dark ? "print-sheet bg-night text-ivory" : "print-section text-ink"}>
      {title && <h2 className={`mb-6 text-[34px] ${dark ? "text-ivory" : "text-navy"}`}>{title}</h2>}
      {children}
    </section>
  );
}

/** Itinerary document — the same markup renders the online itinerary and the PDF (docs/pdf-spec.md). */
// Images use same-site relative paths, so they load over HTTPS in the browser and in the server renderer.
export default async function ItineraryDocument({ q }: { q: Q; origin?: string }) {
  const s = q.snapshot, pk = s.package, b = q.price_breakdown;
  const stopCity = (o?: number | null) => s.stops.find((x: any) => x.order === o)?.city;
  const hotelFor = (o: number) => s.hotels.find((h: any) => h.stop_order === o);
  const meals = s.days.reduce((a: number[], d: any) => [a[0] + +d.meal_b, a[1] + +d.meal_l, a[2] + +d.meal_d], [0, 0, 0]);
  const qr = await QRCode.toDataURL(q.whatsapp_url, { margin: 0, width: 220, color: { dark: "#0A1F44", light: "#FBF7EE" } });
  const policy = (kind: string) => s.policies.filter((p: any) => p.kind === kind);
  const img = (u?: string | null) => u || undefined;
  const selectedOptions = s.options.filter((o: any) => o.selected && !o.default_selected);
  const changedDays = s.days.reduce((n: number, d: any) => n + (d.options?.length ? 1 : 0), 0);

  const facts: [string, string | null][] = [
    ["Duration", `${pk.nights} Nights / ${pk.days} Days`], ["Max group size", pk.max_group_size ? `${pk.max_group_size} travellers` : null],
    ["Hotels", `${s.hotel_class}★ hotels`], ["Vehicle", pk.vehicle], ["Flights", pk.flights_included ? `Included${pk.flights_note ? ` (${pk.flights_note})` : ""}` : "Not included"],
    ["Itinerary", s.stops.map((x: any) => `${x.nights ? `${x.nights}N ` : ""}${x.city}`).join(", ")],
  ];

  return (
    <div className="print-root">
      {/* 1. Cover */}
      <section className="print-sheet bg-night !p-0 text-ivory">
        {img(pk.hero_url) && <img src={img(pk.hero_url)} alt="" className="absolute inset-0 h-[58%] w-full object-cover opacity-80" />}
        <div className="absolute inset-x-0 top-0 h-[58%] bg-gradient-to-b from-night/40 via-transparent to-night" />
        <div className="relative flex min-h-[285mm] flex-col justify-end p-[16mm]">
          <img src="/brand/mark.png" alt="" className="absolute left-[16mm] top-[14mm] h-10" />
          <p className="absolute right-[16mm] top-[16mm] text-right text-[9px] tracking-[0.3em] text-gold2">ITINERARY {q.number}<br />PREPARED FOR {q.customer.name.toUpperCase()}</p>
          <h1 className="text-[54px] leading-[.95] text-ivory">{pk.title}</h1>
          <div className="mt-8 grid grid-cols-3 gap-x-6 gap-y-5">
            {facts.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className={k === "Itinerary" ? "col-span-3" : ""}><Label>{k}</Label><p className="mt-1 text-[12px] text-ivory/90">{v}</p></div>
            ))}
          </div>
          <div className="mt-8 grid grid-cols-3 items-end gap-6 border-t border-gold2/25 pt-6">
            <div><Label>Market price</Label><p className="mt-1 text-[16px] text-soft line-through">{formatINR(b.market_total_paise)}</p></div>
            <div><Label>You save</Label><p className="mt-1 text-[16px] text-gold2">{formatINR(b.savings_paise)}</p></div>
            <div><Label>Your price</Label><p className="price mt-1 text-[34px] leading-none text-ivory">{formatINR(b.total_paise)}</p>
              <p className="text-[9px] text-soft">{b.travellers.adults} adult{b.travellers.adults > 1 ? "s" : ""}{b.travellers.children_with_bed + b.travellers.children_without_bed ? ` + ${b.travellers.children_with_bed + b.travellers.children_without_bed} child` : ""} · valid till {q.valid_until}</p></div>
          </div>
        </div>
      </section>

      {/* 2. Journey + 3. Trip summary */}
      <Page title="The Journey">
        <p className="font-serif text-[19px] leading-relaxed">{pk.journey_intro}</p>
        <div className="mt-8 grid grid-cols-2 gap-5 text-[11px]">
          {pk.tour_manager && <div><Label>Tour manager</Label><p className="mt-1">{pk.tour_manager}</p></div>}
          {pk.tips_note && <div><Label>Tips</Label><p className="mt-1">{pk.tips_note}</p></div>}
          <div><Label>Meals</Label><p className="mt-1">{pk.meals_summary ?? `${meals[0]} breakfasts, ${meals[1]} lunches, ${meals[2]} dinners`}{pk.diet_options?.length ? ` (${pk.diet_options.join(" / ")})` : ""}</p></div>
          {pk.visa_note && <div><Label>Visa</Label><p className="mt-1">{pk.visa_note}</p></div>}
        </div>
        {pk.joining_note && <p className="mt-6 rounded-xl border border-gold/40 p-4 text-[10.5px]"><b>Joining direct: </b>{pk.joining_note}</p>}
        {(selectedOptions.length > 0 || changedDays > 0) && (
          <div className="mt-6 rounded-xl bg-sand p-4 text-[11px]"><Label>Your customisations</Label>
            <ul className="mt-2 list-disc pl-4">{selectedOptions.map((o: any) => <li key={o.key}>{o.label}{o.day_number ? ` (Day ${o.day_number})` : ""}</li>)}</ul></div>
        )}
        <h2 className="mb-4 mt-10 text-[28px] text-navy">Trip Summary</h2>
        <table className="w-full text-[11px]"><tbody>
          {s.days.map((d: any, i: number) => {
            const newStop = i === 0 || s.days[i - 1].stop_order !== d.stop_order;
            const h = newStop && d.stop_order ? hotelFor(d.stop_order) : null;
            return (
              <tr key={d.day_number} className="avoid-break border-t border-line align-top">
                <td className="w-[52px] py-2 font-bold text-gold">DAY {String(d.day_number).padStart(2, "0")}</td>
                <td className="py-2">{d.title}{h && <span className="block text-[9.5px] text-muted">Hotel: {h.name} · {stopCity(d.stop_order)} · {h.room_type ?? ""} {h.board ? `· ${h.board}` : ""}</span>}</td>
              </tr>
            );
          })}
        </tbody></table>
      </Page>

      {/* 4. Route + 5. Map */}
      <Page title="Your Route">
        <div className="grid grid-cols-3 gap-3">
          {s.stops.map((x: any, i: number) => (
            <div key={i} className="avoid-break overflow-hidden rounded-xl bg-navy text-ivory">
              {img(x.image_url) && <img src={img(x.image_url)} alt="" className="h-[26mm] w-full object-cover" />}
              <div className="p-3"><p className="text-[9px] tracking-[0.25em] text-gold2">{x.optional ? "ADDED" : `STOP ${i + 1}`} · {x.nights} {x.nights === 1 ? "NIGHT" : "NIGHTS"}</p>
                <p className="font-serif text-[18px]">{x.city}</p></div>
            </div>
          ))}
        </div>
        <h2 className="mb-4 mt-8 text-[28px] text-navy">Route Map</h2>
        <div className="h-[118mm] overflow-hidden rounded-[14px] bg-navy"><PrintMap stops={s.stops} /></div>
      </Page>

      {/* 6. Highlights */}
      <Page title="Highlights">
        <ul className="columns-2 gap-8 text-[12px]">{[...(pk.highlights ?? []), ...selectedOptions.map((o: any) => o.label)].map((h: string, i: number) => (
          <li key={i} className="avoid-break mb-2.5 flex gap-2"><span className="text-gold">✦</span>{h}</li>))}</ul>
        {pk.food_highlights?.length > 0 && <><h3 className="mb-3 mt-8 text-[22px] text-navy">Food on the way</h3>
          <ul className="columns-2 gap-8 text-[12px]">{pk.food_highlights.map((h: string, i: number) => <li key={i} className="mb-2 flex gap-2"><span className="text-gold">✦</span>{h}</li>)}</ul></>}
      </Page>

      {/* 7. Day by day */}
      <Page title="Day by Day">
        {s.days.map((d: any) => (
          <article key={d.day_number} className="avoid-break mb-7 grid grid-cols-[70px_1fr] gap-5 border-t border-line pt-5">
            <div><p className="font-serif text-[30px] leading-none text-gold">{String(d.day_number).padStart(2, "0")}</p>
              <p className="mt-1 text-[9px] tracking-[0.2em] text-muted">{(stopCity(d.stop_order) ?? "").toUpperCase()}</p>
              <div className="mt-2 flex gap-1">{MEALS.map((m, i) => {
                const on = [d.meal_b, d.meal_l, d.meal_d][i];
                return <span key={m} className={`grid h-5 w-5 place-items-center rounded-full text-[8.5px] font-bold ${on ? "bg-navy text-gold2" : "border border-line text-soft"}`}>{m}</span>;
              })}</div></div>
            <div><h3 className="text-[19px] text-navy">{d.title}</h3>
              {d.meal_note && <p className="text-[9.5px] uppercase tracking-[0.18em] text-gold">{d.meal_note}</p>}
              {img(d.image_url) && <img src={img(d.image_url)} alt="" className="mt-2 h-[42mm] w-full rounded-[10px] object-cover" />}
              <p className="mt-1.5 text-[11px] leading-relaxed">{d.description}</p>
              {d.options?.map((o: any) => <p key={o.key} className="mt-2 text-[10.5px]"><b className="text-gold">Your choice: </b>{o.label}{o.description ? ` — ${o.description}` : ""}</p>)}</div>
          </article>
        ))}
      </Page>

      {/* 8. Stay + 9/10. Included / not */}
      <Page title="Where You'll Stay">
        <div className="grid grid-cols-2 gap-3">
          {s.stops.filter((x: any) => !x.optional).map((x: any) => { const h = hotelFor(x.order); return h ? (
            <div key={x.order} className="avoid-break rounded-xl border border-line p-4"><Label>{x.city} · {x.nights} {x.nights === 1 ? "night" : "nights"}</Label>
              <p className="mt-1 font-serif text-[17px]">{h.name}{h.or_similar ? <span className="font-sans text-[10px] text-muted"> or similar</span> : null}</p>
              <p className="text-[10.5px] text-muted">{[h.room_type, h.board].filter(Boolean).join(" · ")}</p></div>) : null; })}
        </div>
        <h2 className="mb-4 mt-10 text-[28px] text-navy">What&apos;s Included</h2>
        <ul className="space-y-1.5 text-[11px]">{s.inclusions.filter((i: any) => i.stop_order == null).map((i: any, k: number) => <li key={k}>✓ {i.text}</li>)}</ul>
        {s.stops.map((x: any) => { const list = s.inclusions.filter((i: any) => i.stop_order === x.order); return list.length ? (
          <div key={x.order} className="avoid-break mt-4"><Label>{x.city} · {x.nights}N</Label>
            <ul className="mt-1 space-y-1 text-[11px]">{list.map((i: any, k: number) => <li key={k}>✓ {i.text}</li>)}</ul></div>) : null; })}
        <h2 className="mb-4 mt-10 text-[28px] text-navy">What&apos;s Not Included</h2>
        <ul className="space-y-1.5 text-[11px] text-muted">{s.exclusions.map((e: string, k: number) => <li key={k}>– {e}</li>)}</ul>
      </Page>

      {/* 11–15. Expect, visa, payment, cancellation, hold, T&C */}
      <Page title="Good to Know">
        {[...policy("what_to_expect"), ...(pk.what_to_expect?.length ? [{ title: "For this journey", bullets: pk.what_to_expect }] : [])].map((p: any, i: number) => (
          <div key={i} className="avoid-break mb-5"><h3 className="text-[18px] text-navy">{p.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-[11px]">{p.bullets?.map((x: string, k: number) => <li key={k}>{x}</li>)}</ul></div>
        ))}
        {policy("visa").map((p: any, i: number) => <div key={i} className="avoid-break mb-5"><h3 className="text-[18px] text-navy">{p.title}</h3>
          <div className="mt-1 text-[11px]" dangerouslySetInnerHTML={{ __html: p.body ?? "" }} /></div>)}
        <div className="grid grid-cols-2 gap-6">
          {[...policy("payment"), ...policy("cancellation"), ...policy("hold")].map((p: any, i: number) => (
            <div key={i} className="avoid-break"><h3 className="text-[18px] text-navy">{p.title}</h3>
              {p.body && <div className="mt-1 text-[9.5px] text-muted" dangerouslySetInnerHTML={{ __html: p.body }} />}
              <table className="mt-2 w-full text-[10.5px]"><tbody>{p.rows?.map((r: any, k: number) => (
                <tr key={k} className="border-t border-line"><td className="py-1.5 pr-2 text-muted">{r.label}</td><td className="py-1.5 text-right font-bold">{r.value}</td></tr>))}</tbody></table></div>
          ))}
        </div>
        <div className="mt-6 rounded-xl bg-sand p-4 text-[10.5px]"><Label>Price breakdown</Label>
          <table className="mt-2 w-full"><tbody>
            {b.lines.map((l: any, k: number) => <tr key={k}><td className="py-0.5">{l.label}{l.qty > 1 ? ` × ${l.qty}` : ""}</td><td className="text-right tabular-nums">{formatINR(l.amount_paise)}</td></tr>)}
            {b.gst_paise > 0 && <tr><td>GST ({b.gst_percent}%)</td><td className="text-right tabular-nums">{formatINR(b.gst_paise)}</td></tr>}
            {b.tcs_paise > 0 && <tr><td>TCS ({b.tcs_percent}%, adjustable in ITR)</td><td className="text-right tabular-nums">{formatINR(b.tcs_paise)}</td></tr>}
            <tr className="border-t border-line font-bold"><td className="pt-1">Total</td><td className="pt-1 text-right tabular-nums">{formatINR(b.total_paise)}</td></tr>
          </tbody></table></div>
      </Page>

      {policy("terms").length > 0 && (
        <Page title="Terms & Conditions">
          {policy("terms").map((p: any, i: number) => (
            <div key={i}>{p.body && <div className="text-[9.5px] text-muted" dangerouslySetInnerHTML={{ __html: p.body }} />}
              <ol className="mt-2 list-decimal space-y-2 pl-4 text-[10.5px] leading-relaxed">{p.bullets?.map((x: string, k: number) => <li key={k}>{x}</li>)}</ol></div>
          ))}
        </Page>
      )}

      {/* 16. Contact */}
      <Page dark>
        <div className="flex min-h-[250mm] flex-col justify-between">
          <div><img src="/brand/logo.png" alt="Apexora Holidays" className="w-[70mm]" />
            <h2 className="mt-12 text-[46px] text-ivory">Talk to Apexora</h2>
            <p className="mt-3 max-w-[120mm] text-[13px] text-soft">Your advisor is one call or WhatsApp away. Quote <b className="text-gold2">{q.number}</b> when you get in touch.</p></div>
          <div className="grid grid-cols-[1fr_46mm] items-end gap-10">
            <div className="space-y-4 text-[12px]">
              {q.advisor && <div><Label>Your advisor</Label><p className="mt-1 text-[16px]">{q.advisor.name}{q.advisor.phone ? ` · ${q.advisor.phone}` : ""}</p></div>}
              {q.contact.phone && <div><Label>Call</Label><p className="mt-1">{q.contact.phone}</p></div>}
              {q.contact.email && <div><Label>Write</Label><p className="mt-1">{q.contact.email}</p></div>}
              {q.contact.address && <div><Label>Office</Label><p className="mt-1">{q.contact.address}</p></div>}
            </div>
            <div className="text-center"><img src={qr} alt="WhatsApp QR" className="w-full rounded-lg" /><p className="mt-2 text-[9px] tracking-[0.2em] text-gold2">SCAN TO WHATSAPP</p></div>
          </div>
        </div>
      </Page>
    </div>
  );
}
