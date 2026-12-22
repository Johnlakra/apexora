"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth";
import ReminderDialog, { type LeadRef } from "./ReminderDialog";
import DueNowWatcher from "./DueNowWatcher";

type Ctx = { open: (lead?: LeadRef | null) => void; canCreate: boolean };
const ReminderCtx = createContext<Ctx>({ open: () => {}, canCreate: false });
export const useReminder = () => useContext(ReminderCtx);

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
};

/**
 * R31 quick-add from anywhere: header button, the `N` key (when not typing and no dialog is open) and buttons on the
 * lead page all open the same dialog. On a lead page the lead is filled in automatically.
 */
export function ReminderProvider({ children }: { children: React.ReactNode }) {
  const { ability } = useAuth();
  const qc = useQueryClient();
  const path = usePathname();
  const [state, setState] = useState<{ open: boolean; lead: LeadRef | null }>({ open: false, lead: null });
  const canCreate = ability.can("create", "tasks");

  const leadFromPage = useCallback((): LeadRef | null => {
    const m = path.match(/^\/leads\/(\d+)/);
    if (!m) return null;
    const l = qc.getQueryData<any>(["lead", m[1]]);
    return l ? { id: l.id, label: `${l.customer?.name ?? "Lead"} · ${l.code}` } : { id: Number(m[1]), label: "This lead" };
  }, [path, qc]);

  const open = useCallback((lead?: LeadRef | null) => {
    if (!canCreate) return;
    setState({ open: true, lead: lead === undefined ? leadFromPage() : lead });
  }, [canCreate, leadFromPage]);

  useEffect(() => {
    if (!canCreate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
      if (document.querySelector("[role=dialog]")) return;
      e.preventDefault(); open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canCreate, open]);

  const value = useMemo(() => ({ open, canCreate }), [open, canCreate]);
  return (
    <ReminderCtx.Provider value={value}>
      {children}
      <DueNowWatcher />
      {state.open && <ReminderDialog lead={state.lead} onClose={() => setState({ open: false, lead: null })} />}
    </ReminderCtx.Provider>
  );
}
