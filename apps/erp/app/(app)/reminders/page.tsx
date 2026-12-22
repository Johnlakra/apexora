"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api, qs } from "@/lib/api";
import type { Page, TaskOut } from "@/lib/types";
import Guard from "@/components/Guard";
import { useReminder } from "@/components/tasks/ReminderProvider";
import { TaskList } from "@/components/tasks/TaskList";
import { Button, Card, Chip, ErrorBox, PageHeader, Pager, SkeletonRows } from "@/components/ui";

const VIEWS = [["today", "Today"], ["overdue", "Overdue"], ["upcoming", "Coming up"], ["done", "Done"]] as const;
const EMPTY: Record<string, string> = { today: "Nothing due today.", overdue: "Nothing overdue — well done.", upcoming: "No reminders coming up.", done: "Nothing ticked off yet." };

/** All reminders in one simple list: Today / Overdue / Coming up / Done. */
function Reminders() {
  const { open, canCreate } = useReminder();
  const [when, setWhen] = useState<(typeof VIEWS)[number][0]>("today");
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["tasks", "page", when, page], queryFn: () => api<Page<TaskOut>>(`/v1/tasks${qs({ when, page, page_size: 50 })}`) });
  return (
    <>
      <PageHeader title="Reminders" subtitle="Everything you promised to do. Tick it off when it's done."
        actions={canCreate && <Button onClick={() => open(null)}><Plus className="h-4 w-4" />New reminder</Button>} />
      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist">{VIEWS.map(([k, label]) => <Chip key={k} role="tab" aria-selected={when === k} on={when === k} onClick={() => { setWhen(k); setPage(1); }}>{label}</Chip>)}</div>
      {q.isLoading ? <SkeletonRows /> : q.error ? <ErrorBox error={q.error} /> : (
        <Card>
          {when === "done" ? (
            <ul className="divide-y divide-line">{q.data!.items.map((t) => <li key={t.id} className="py-2.5 text-[14px] text-muted line-through decoration-muted/40">{t.title}{t.customer_name ? ` · ${t.customer_name}` : ""}</li>)}
              {!q.data!.items.length && <li className="text-[13px] text-muted">{EMPTY.done}</li>}</ul>
          ) : <TaskList items={q.data!.items} empty={<p className="text-[13px] text-muted">{EMPTY[when]} {canCreate && "Press N anywhere to add a reminder."}</p>} />}
          <Pager page={q.data!.page} pageSize={q.data!.page_size} total={q.data!.total} onPage={setPage} />
        </Card>
      )}
    </>
  );
}
export default function Page() { return <Guard module="tasks"><Reminders /></Guard>; }
