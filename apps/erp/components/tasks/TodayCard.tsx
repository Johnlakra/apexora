"use client";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api, qs } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Page, TaskOut } from "@/lib/types";
import { Button, Card } from "@/components/ui";
import { useReminder } from "./ReminderProvider";
import { TaskList } from "./TaskList";

const fetchTasks = (p: Record<string, unknown>) => api<Page<TaskOut>>(`/v1/tasks${qs({ page_size: 50, ...p })}`);

/** Dashboard "Today": overdue + due today, oldest first, one tap to tick off. */
export function TodayCard({ className }: { className?: string }) {
  const { ability } = useAuth();
  const { open, canCreate } = useReminder();
  const enabled = ability.can("list", "tasks");
  const overdue = useQuery({ queryKey: ["tasks", "overdue"], queryFn: () => fetchTasks({ when: "overdue" }), enabled, refetchInterval: 60_000 });
  const today = useQuery({ queryKey: ["tasks", "today"], queryFn: () => fetchTasks({ when: "today" }), enabled, refetchInterval: 60_000 });
  if (!enabled) return null;
  const seen = new Set<number>();
  const items = [...(overdue.data?.items ?? []), ...(today.data?.items ?? [])].filter((t) => !seen.has(t.id) && !!seen.add(t.id)).sort((a, b) => a.due_at.localeCompare(b.due_at));
  return (
    <Card title="Today" className={className} action={canCreate && <Button size="sm" variant="outline" onClick={() => open(null)}><Plus className="h-4 w-4" />Reminder</Button>}>
      {overdue.isLoading || today.isLoading ? <p className="text-[13px] text-muted">Loading…</p> : overdue.error || today.error ? <p className="text-[13px] text-red-700">Couldn&apos;t load reminders.</p> : (
        <TaskList items={items} empty={<p className="text-[13px] text-muted">Nothing due today. {canCreate ? <>When a customer asks you to call back, tap <b>Reminder</b> (or press <kbd className="rounded border border-line px-1">N</kbd>) so you don&apos;t forget.</> : null}</p>} />
      )}
    </Card>
  );
}

/** Lead page: this lead's open reminders + quick add (prefilled with the lead). */
export function LeadReminders({ lead }: { lead: any }) {
  const { ability } = useAuth();
  const { open, canCreate } = useReminder();
  const q = useQuery({ queryKey: ["tasks", "lead", lead.id], queryFn: () => fetchTasks({ lead_id: lead.id }), enabled: ability.can("list", "tasks") });
  if (!ability.can("list", "tasks") && !canCreate) return null;
  const openItems = (q.data?.items ?? []).filter((t) => !t.is_done);
  return (
    <Card title="Reminders" action={canCreate && <Button size="sm" variant="outline" onClick={() => open({ id: lead.id, label: `${lead.customer.name} · ${lead.code}` })}><Plus className="h-4 w-4" />Add</Button>}>
      {q.isLoading ? <p className="text-[13px] text-muted">Loading…</p> : <TaskList items={openItems} showLead={false} empty={<p className="text-[13px] text-muted">No reminders for this lead. Add one so you remember to follow up.</p>} />}
    </Card>
  );
}
