"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatINR, paiseToRupees, rupeesToPaise } from "@apexora/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { Button, Input } from "@/components/ui";

/**
 * R30 "Your cost / Selling price / Margin" under a customer quote. The API only sends the cost fields to people
 * with suppliers:view — when they're absent this renders nothing. Manual cost override needs suppliers:update.
 */
export default function QuoteMargin({ q, leadId }: { q: any; leadId: string }) {
  const { ability } = useAuth();
  const qc = useQueryClient();
  const lock = useSubmitLock();
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  if (!("cost_paise" in q) && !("margin_paise" in q)) return null;
  const canEdit = ability.can("update", "suppliers");
  const cost: number | null = q.cost_paise ?? null;
  const selling: number | null = q.selling_paise ?? null;
  const margin: number | null = q.margin_paise ?? null;
  const pct = margin != null && selling ? Math.round((margin / selling) * 1000) / 10 : null;

  const put = (cost_paise: number | null) => lock.run(() => api(`/v1/quotes/${q.id}/cost`, { method: "PUT", json: { cost_paise } }),
    { success: cost_paise == null ? "Using the chosen supplier rates" : "Cost saved" })
    .then((r) => { if (r !== undefined) { setEditing(false); qc.invalidateQueries({ queryKey: ["lead-quotes", leadId] }); } });

  return (
    <div className="mt-2 w-full rounded-[10px] bg-sand/50 px-3 py-2 text-[12px]">
      {editing ? (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (val !== "") put(rupeesToPaise(Number(val))); }}>
          <label className="flex items-center gap-2 font-bold text-muted">Your total cost ₹<Input autoFocus type="number" min={0} inputMode="numeric" className="h-8 w-32" value={val} onChange={(e) => setVal(e.target.value)} /></label>
          <Button size="sm" loading={lock.pending} disabled={val === ""}>Save</Button>
          {q.cost_source === "manual" && <Button type="button" size="sm" variant="ghost" disabled={lock.pending} onClick={() => put(null)}>Use supplier rates instead</Button>}
          <Button type="button" size="sm" variant="ghost" disabled={lock.pending} onClick={() => setEditing(false)}>Cancel</Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span><span className="text-muted">Your cost</span> <b>{cost == null ? "not set" : formatINR(cost)}</b>{cost != null && <span className="text-muted"> ({q.cost_source === "manual" ? "typed in" : "from chosen suppliers"})</span>}</span>
          <span><span className="text-muted">Selling</span> <b>{formatINR(selling)}</b> <span className="text-muted">(before tax)</span></span>
          {margin != null && <span className={margin < 0 ? "font-bold text-red-700" : "font-bold text-green-700"}>Margin {formatINR(margin)}{pct != null ? ` · ${pct}%` : ""}</span>}
          {canEdit && <Button size="sm" variant="link" className="h-auto" onClick={() => { setVal(cost == null ? "" : String(paiseToRupees(cost))); setEditing(true); }}>{cost == null ? "Add my cost" : "Change cost"}</Button>}
        </div>
      )}
    </div>
  );
}
