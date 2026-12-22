"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, ChevronDown, Copy, Mail, MessageCircle, Phone, Plus } from "lucide-react";
import { SOURCE_LABELS } from "@apexora/shared";
import { useAuth } from "@/lib/auth";
import { useReminder } from "@/components/tasks/ReminderProvider";
import { waLink } from "@/components/crm/suppliers";
import { Button } from "@/components/ui";

/** Name + the four things Ankita does most on a call: Call · WhatsApp · Reminder · New quote (copy-a-package inside). */
export default function LeadHeader({ l, onNewQuote, onCustomTrip }: { l: any; onNewQuote: () => void; onCustomTrip: () => void }) {
  const { ability } = useAuth();
  const { open: openReminder, canCreate: canRemind } = useReminder();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menu]);
  const first = l.customer.name.split(" ")[0];
  const canQuote = ability.can("create", "quotes");
  const canCopy = ability.can("create", "packages");

  return (
    <>
      <Link href="/leads" className="mb-3 inline-flex items-center gap-1 text-[13px] font-bold text-muted hover:text-navy [@media(pointer:coarse)]:min-h-11"><ArrowLeft className="h-4 w-4" />All leads</Link>
      <p className="text-[12px] font-bold tracking-widest text-gold">{l.code} · {SOURCE_LABELS[l.source] ?? l.source}{l.customer_type === "b2b" ? " · B2B" : ""}</p>
      <h1 className="text-[34px] leading-none text-navy sm:text-[38px]">{l.customer.name}</h1>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {l.customer.phone && <a href={`tel:${l.customer.phone}`}><Button variant="outline" className="w-full"><Phone className="h-4 w-4" />Call</Button></a>}
        {l.customer.phone && <a href={waLink(l.customer.phone, `Hi ${first}, this is Apexora Holidays about your enquiry ${l.code}.`)} target="_blank" rel="noreferrer"><Button variant="outline" className="w-full"><MessageCircle className="h-4 w-4 text-green-700" />WhatsApp</Button></a>}
        {canRemind && <Button variant="outline" onClick={() => openReminder({ id: l.id, label: `${l.customer.name} · ${l.code}` })}><Bell className="h-4 w-4" />Reminder</Button>}
        {(canQuote || canCopy) && (
          <div ref={menuRef} className="relative flex">
            {canQuote && <Button className={canCopy ? "flex-1 rounded-r-none" : "flex-1"} onClick={onNewQuote}><Plus className="h-4 w-4" />New quote</Button>}
            {canCopy && <Button aria-label="More ways to start a quote" aria-expanded={menu} className={canQuote ? "rounded-l-none border-l border-white/20 px-2" : "flex-1"} onClick={() => setMenu((m) => !m)}>
              {!canQuote && <span>Custom trip</span>}<ChevronDown className="h-4 w-4" /></Button>}
            {menu && (
              <div role="menu" className="absolute right-0 top-12 z-20 w-72 rounded-[12px] border border-line bg-white p-1 shadow-xl">
                <button role="menuitem" className="flex w-full items-start gap-2 rounded-[8px] p-3 text-left hover:bg-sand" onClick={() => { setMenu(false); onCustomTrip(); }}>
                  <Copy className="mt-0.5 h-4 w-4 text-gold" /><span><b className="text-navy">Start from a copy…</b><span className="block text-[12px] text-muted">Make a private package just for {first} — change hotels, days and prices freely.</span></span>
                </button>
              </div>
            )}
          </div>
        )}
        {l.customer.email && <a href={`mailto:${l.customer.email}?subject=${encodeURIComponent(`Your Apexora enquiry ${l.code}`)}`} className="hidden sm:inline"><Button variant="ghost"><Mail className="h-4 w-4" />Email</Button></a>}
      </div>
    </>
  );
}
