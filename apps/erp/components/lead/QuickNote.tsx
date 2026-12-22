"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { WhenPicker, whenLabel } from "@/components/tasks/ReminderDialog";
import { Button, Card, Chip, Textarea } from "@/components/ui";

const TYPES = [["call", "Call"], ["whatsapp", "WhatsApp"], ["email", "Email"], ["meeting", "Meeting"], ["note", "Note"]] as const;

/**
 * "What happened?" + optional reminder in one save. Reminders are the single follow-up mechanism on the lead page
 * (the API keeps lead.next_follow_up_at in step with the earliest open reminder).
 */
export default function QuickNote({ l, onSaved }: { l: any; onSaved: () => void }) {
  const { ability } = useAuth();
  const qc = useQueryClient();
  const lock = useSubmitLock();
  const [type, setType] = useState<string>("call");
  const [body, setBody] = useState("");
  const [due, setDue] = useState<Date | null>(null);
  const [pickerKey, setPickerKey] = useState(0);
  const canRemind = ability.can("create", "tasks");
  if (!ability.can("update", "leads") && !canRemind) return null;
  const first = l.customer.name.split(" ")[0];

  async function save() {
    const text = body.trim();
    if (!text && !due) return;
    const r = await lock.run(async (key) => {
      if (text) await api(`/v1/leads/${l.id}/activities`, { method: "POST", json: { type, body: text } });
      if (due && canRemind) {
        const title = text ? `Follow up with ${first}: ${text.length > 80 ? `${text.slice(0, 80)}…` : text}` : `Follow up with ${first}`;
        await api("/v1/tasks", { method: "POST", idempotencyKey: key, json: { title, due_at: due.toISOString(), lead_id: l.id } });
      }
      return true;
    });
    if (!r) return;
    toast.success(due ? `Saved — reminder ${whenLabel(due.toISOString())}` : "Saved");
    setBody(""); setDue(null); setPickerKey((k) => k + 1);
    qc.invalidateQueries({ queryKey: ["tasks"] }); onSaved();
  }

  return (
    <Card title="What happened?">
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {ability.can("update", "leads") && <>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Type">{TYPES.map(([k, label]) => <Chip key={k} on={type === k} onClick={() => setType(k)}>{label}</Chip>)}</div>
          <Textarea className="min-h-[70px]" aria-label="Note" placeholder={`e.g. Spoke to ${first}, wants 4★ hotels, will confirm dates by Friday`} value={body} onChange={(e) => setBody(e.target.value)} />
        </>}
        {canRemind && <div><span className="mb-1 block text-[12px] font-bold text-muted">Remind me to follow up</span><WhenPicker key={pickerKey} value={due} onChange={setDue} allowNone /></div>}
        <div className="flex justify-end"><Button loading={lock.pending} disabled={!body.trim() && !due}>{due && !body.trim() ? "Set reminder" : "Save"}</Button></div>
      </form>
    </Card>
  );
}
