"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { guardedPush } from "@/lib/useUnsavedGuard";
import type { Page, TaskOut } from "@/lib/types";

const SEEN_KEY = "apx-due-seen";
/** Only reminders that came due recently pop up; older overdue ones live in the badge and the Today list. */
const FRESH_MS = 15 * 60 * 1000;
const POLL_MS = 30_000;

const readSeen = (): number[] => { try { return JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "[]"); } catch { return []; } };
const markSeen = (ids: number[]) => { try { sessionStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), ...ids])].slice(-500))); } catch { /* private mode */ } };

/** R31: "Due now: …" toast that stays until acted on (Open lead / Done). Polls every 30 s while the tab is visible. */
export default function DueNowWatcher() {
  const { ability } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["tasks", "today", "watch"], queryFn: () => api<Page<TaskOut>>("/v1/tasks?when=today&page_size=100"),
    enabled: ability.can("list", "tasks"), refetchInterval: POLL_MS, refetchIntervalInBackground: false });

  useEffect(() => {
    if (!q.data) return;
    const now = Date.now();
    const seen = new Set(readSeen());
    const due = q.data.items.filter((t) => !t.is_done && !seen.has(t.id) && new Date(t.due_at).getTime() <= now);
    if (!due.length) return;
    markSeen(due.map((t) => t.id));
    due.filter((t) => now - new Date(t.due_at).getTime() <= FRESH_MS).forEach((t) => {
      const who = t.customer_name ?? t.lead_code;
      toast(`Due now: ${t.title}`, {
        id: `due-${t.id}`, duration: Infinity, description: who ?? undefined,
        action: t.lead_id ? { label: "Open lead", onClick: () => guardedPush(router, `/leads/${t.lead_id}`) } : undefined,
        cancel: ability.can("update", "tasks") ? { label: "Done", onClick: () => {
          api(`/v1/tasks/${t.id}`, { method: "PATCH", json: { done: true } })
            .then(() => { toast.success("Marked done"); qc.invalidateQueries({ queryKey: ["tasks"] }); })
            .catch((e) => toast.error((e as Error).message));
        } } : undefined,
      });
    });
  }, [q.data, router, qc, ability]);
  return null;
}
