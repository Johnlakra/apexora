"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, Check, Circle } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useReminder } from "./ReminderProvider";
import { whenLabel } from "./ReminderDialog";
import type { TaskCounts, TaskOut } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Reminders with one-tap "done" (and Undo in the toast). */
export function TaskList({ items, showLead = true, empty }: { items: TaskOut[]; showLead?: boolean; empty?: React.ReactNode }) {
  const qc = useQueryClient();
  const { ability } = useAuth();
  const [hidden, setHidden] = useState<number[]>([]);
  const busy = useRef(new Set<number>());
  const canDone = ability.can("update", "tasks");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["tasks"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); };

  async function setDone(t: TaskOut, done: boolean) {
    if (busy.current.has(t.id)) return;
    busy.current.add(t.id);
    setHidden((h) => (done ? [...h, t.id] : h.filter((x) => x !== t.id)));
    try {
      await api(`/v1/tasks/${t.id}`, { method: "PATCH", json: { done } });
      if (done) toast.success(`Done: ${t.title}`, { action: { label: "Undo", onClick: () => setDone(t, false) } });
      refresh();
    } catch (e) {
      setHidden((h) => (done ? h.filter((x) => x !== t.id) : [...h, t.id]));
      toast.error((e as Error).message);
    } finally { busy.current.delete(t.id); }
  }

  const visible = items.filter((t) => !hidden.includes(t.id));
  if (!visible.length) return <>{empty}</>;
  return (
    <ul className="divide-y divide-line">
      {visible.map((t) => (
        <li key={t.id} className="flex items-start gap-3 py-2.5">
          <button type="button" disabled={!canDone} onClick={() => setDone(t, true)} aria-label={`Mark "${t.title}" as done`} title="Mark as done"
            className="group mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted hover:text-green-700 disabled:opacity-40 [@media(pointer:coarse)]:-m-2.5 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11">
            <Circle className="h-5 w-5 group-hover:hidden" /><Check className="hidden h-5 w-5 group-hover:block" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold leading-snug">{t.title}</p>
            <p className="text-[12px] text-muted">
              <span className={cn(t.is_overdue && "font-bold text-red-700")}>{t.is_overdue ? "Overdue · " : ""}{whenLabel(t.due_at)}</span>
              {showLead && t.lead_id && <> · <Link href={`/leads/${t.lead_id}`} className="font-bold text-navy hover:underline">{t.customer_name ?? t.lead_code ?? "Lead"}</Link></>}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Header button: opens quick-add; badge = reminders needing attention (refreshes every minute). */
export function ReminderHeaderButton() {
  const { ability } = useAuth();
  const { open, canCreate } = useReminder();
  const s = useQuery({ queryKey: ["tasks", "summary"], queryFn: () => api<TaskCounts>("/v1/tasks/summary"), enabled: ability.can("list", "tasks"), refetchInterval: 60_000 });
  if (!canCreate && !ability.can("list", "tasks")) return null;
  // `attention` = overdue + due later today, each counted once; red while anything is overdue
  const overdue = s.data?.overdue ?? 0; const today = s.data?.today ?? 0;
  const n = s.data?.attention ?? 0;
  const title = s.data ? `${overdue} overdue, ${today} due today${canCreate ? " — press N to add" : ""}` : "Reminders";
  return (
    <div className="flex items-center gap-1">
      {canCreate && <button onClick={() => open()} title={title} className="relative inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-white px-3 text-[12px] font-bold text-navy hover:bg-sand">
        <Bell className="h-4 w-4" /><span className="hidden sm:inline">Reminder</span>
        {n > 0 && <span aria-label={title} className={cn("absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold", overdue ? "bg-red-600 text-white" : "bg-gold text-night")}>{n > 99 ? "99+" : n}</span>}
      </button>}
      {!canCreate && n > 0 && <Link href="/" title={title} className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", overdue ? "bg-red-600 text-white" : "bg-gold text-night")}>{n}</Link>}
    </div>
  );
}
