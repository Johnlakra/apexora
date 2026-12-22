"use client";
import { Suspense, use, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import Guard from "@/components/Guard";
import QuoteBuilder from "@/components/crm/QuoteBuilder";
import SupplierRatesPanel from "@/components/crm/SupplierRatesPanel";
import CustomTripDialog from "@/components/crm/CustomTripDialog";
import { LeadReminders } from "@/components/tasks/TodayCard";
import LeadHeader from "@/components/lead/LeadHeader";
import TripCard from "@/components/lead/TripCard";
import QuickNote from "@/components/lead/QuickNote";
import QuotesCard from "@/components/lead/QuotesCard";
import { ActivityCard, CustomerCard, StageOwnerCard } from "@/components/lead/LeadSideCards";
import { Button, ErrorBox, SkeletonRows } from "@/components/ui";

/** Lead page, in the order used on a call: actions → trip → note/reminder → quotes → suppliers → stage → activity → customer. */
function LeadDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const router = useRouter();
  const sp = useSearchParams();
  const { ability } = useAuth();
  const lead = useQuery({ queryKey: ["lead", id], queryFn: () => api(`/v1/leads/${id}`) });
  const quotes = useQuery({ queryKey: ["lead-quotes", id], queryFn: () => api(`/v1/leads/${id}/quotes`), enabled: ability.can("list", "quotes") });
  const [builder, setBuilder] = useState<{ packageId?: number | null } | null>(null);
  const [customTrip, setCustomTrip] = useState(false);
  const [links, setLinks] = useState<Record<number, { share_url: string; token: string }>>({});
  const refresh = () => {
    ["lead", "lead-acts", "lead-quotes"].forEach((k) => qc.invalidateQueries({ queryKey: [k, id] }));
    qc.invalidateQueries({ queryKey: ["leads"] });
  };

  // "Save & make quote" from a custom trip lands here as ?quote=new&package=<id>
  useEffect(() => {
    if (sp.get("quote") !== "new" || !ability.can("create", "quotes")) return;
    setBuilder({ packageId: sp.get("package") ? Number(sp.get("package")) : null });
    router.replace(`/leads/${id}`, { scroll: false });
  }, [sp, id, router, ability]);

  if (lead.isLoading) return <SkeletonRows rows={6} />;
  if (lead.error) return <ErrorBox error={lead.error} />;
  const l = lead.data;
  const canQuote = ability.can("create", "quotes");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <LeadHeader l={l} onNewQuote={() => setBuilder({})} onCustomTrip={() => setCustomTrip(true)} />
      <TripCard l={l} onSaved={refresh} />
      <QuickNote l={l} onSaved={refresh} />
      <LeadReminders lead={l} />
      {ability.can("list", "quotes") && <QuotesCard leadId={id} quotes={quotes.data} links={links} setLinks={setLinks} onChanged={refresh}
        action={canQuote && <Button size="sm" onClick={() => setBuilder({})}><Plus className="h-4 w-4" />New quote</Button>} />}
      {ability.can("list", "suppliers") && <SupplierRatesPanel lead={l} quotes={quotes.data} />}
      <StageOwnerCard l={l} onChanged={refresh} />
      <ActivityCard leadId={id} />
      <CustomerCard l={l} onChanged={refresh} />

      {customTrip && <CustomTripDialog lead={l} onClose={() => setCustomTrip(false)} />}
      {builder && <QuoteBuilder lead={l} defaultPackageId={builder.packageId} onClose={() => setBuilder(null)}
        onCreated={(q) => { setLinks((s) => ({ ...s, [q.id]: { share_url: q.share_url, token: q.share_token } })); refresh(); }} />}
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Guard module="leads" action="view"><Suspense fallback={<SkeletonRows rows={6} />}><LeadDetail id={id} /></Suspense></Guard>;
}
