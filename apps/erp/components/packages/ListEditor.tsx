"use client";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";

/** Generic ordered list editor: add / remove / move rows; row UI supplied by the caller. */
export default function ListEditor<T>({ items, onChange, render, blank, addLabel = "Add", empty }: {
  items: T[]; onChange: (v: T[]) => void; render: (item: T, set: (patch: Partial<T>) => void, i: number) => React.ReactNode;
  blank: () => T; addLabel?: string; empty?: string;
}) {
  const move = (i: number, d: number) => { const n = [...items]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  return (
    <div className="space-y-2">
      {!items.length && empty && <p className="text-[13px] text-muted">{empty}</p>}
      {items.map((it, i) => (
        <div key={i} className="flex gap-2 rounded-[12px] border border-line bg-white p-3">
          <div className="min-w-0 flex-1">{render(it, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))), i)}</div>
          <div className="flex shrink-0 flex-col gap-1">
            <Button type="button" size="icon" variant="ghost" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
            <Button type="button" size="icon" variant="ghost" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
            <Button type="button" size="icon" variant="ghost" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4 text-red-600" /></Button>
          </div>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, blank()])}><Plus className="h-4 w-4" />{addLabel}</Button>
    </div>
  );
}
