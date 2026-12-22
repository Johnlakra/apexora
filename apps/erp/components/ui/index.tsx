"use client";
/* shadcn/ui-style primitives on the Apexora tokens. Owned code — edit freely. (Add more with `npx shadcn add` on your PC.) */
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Loader2, X } from "lucide-react";

type BtnVariant = "default" | "gold" | "outline" | "ghost" | "destructive" | "link";
const btn: Record<BtnVariant, string> = {
  default: "bg-primary text-primary-foreground hover:bg-night",
  gold: "bg-gold text-night hover:bg-gold2",
  outline: "border border-line bg-white hover:bg-sand",
  ghost: "hover:bg-sand",
  destructive: "bg-destructive text-white hover:opacity-90",
  link: "text-navy underline-offset-4 hover:underline px-0",
};
export const Button = forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "icon"; loading?: boolean }>(
  ({ className, variant = "default", size = "md", loading, children, disabled, ...p }, ref) => (
    <button ref={ref} disabled={disabled || loading} {...p}
      className={cn("inline-flex items-center justify-center gap-2 rounded-[10px] font-bold transition-colors disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[12px] [@media(pointer:coarse)]:h-11" : size === "icon" ? "h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11" : "h-10 px-4 text-[13px] [@media(pointer:coarse)]:h-11",
        variant === "link" && "h-auto [@media(pointer:coarse)]:h-auto [@media(pointer:coarse)]:min-h-11", btn[variant], className)}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}{children}
    </button>
  ));
Button.displayName = "Button";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} {...p} className={cn("h-10 w-full rounded-[10px] border border-line bg-white px-3 text-[14px] outline-none placeholder:text-muted/60 focus:border-gold focus:ring-2 focus:ring-gold/20 disabled:bg-sand", className)} />
));
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} {...p} className={cn("min-h-[90px] w-full rounded-[10px] border border-line bg-white px-3 py-2 text-[14px] outline-none focus:border-gold focus:ring-2 focus:ring-gold/20", className)} />
));
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(({ className, ...p }, ref) => (
  <select ref={ref} {...p} className={cn("h-10 w-full rounded-[10px] border border-line bg-white px-3 text-[14px] outline-none focus:border-gold focus:ring-2 focus:ring-gold/20", className)} />
));
Select.displayName = "Select";

export function Label({ children, hint, className }: { children: React.ReactNode; hint?: string; className?: string }) {
  return <span className={cn("mb-1 block text-[12px] font-bold text-muted", className)}>{children}{hint && <span className="ml-1 font-normal text-muted/70">{hint}</span>}</span>;
}
/** Form field: label (+ "*" when required), the control, and an inline error under it. */
export function Field({ label, hint, children, className, required, error }: { label: string; hint?: string; children: React.ReactNode; className?: string; required?: boolean; error?: string | null }) {
  return (
    <label className={cn("block", className)}>
      <Label hint={hint}>{label}{required && <span className="ml-0.5 text-red-700" aria-hidden>*</span>}</Label>{children}
      <FieldError error={error} />
    </label>
  );
}
/** The red line under a field. Use directly for controls that aren't wrapped in <Field> (chips, pickers, lists). */
export function FieldError({ error }: { error?: string | null }) {
  return error ? <span role="alert" className="mt-1 block text-[12px] font-bold text-red-700">{error}</span> : null;
}

/** One required field: `value` is checked for blank ("", spaces, null, empty list); pass `ok` instead for custom checks. */
export type RequiredRule = { key: string; message: string; value?: unknown; ok?: boolean };
export const isBlank = (v: unknown) => v == null || v === false || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && v.length === 0);
const TYPABLE = "input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])";
const FOCUSABLE = `${TYPABLE}, button:not([disabled])`;

/**
 * Inline "please fill this in" errors for any form. On submit call `check(rules)` (rules in screen order): it shows a
 * message under each missing field, focuses the first one and returns false — call it *before* `lock.run()` so the
 * submit lock is never taken and the user can simply fix and retry. `touch(key, value)` clears a message as soon as the
 * field has a value. `reg(key)` goes on the control (or a wrapper around it) so it can be focused.
 */
export function useRequiredFields() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const reg = useCallback((key: string) => (el: HTMLElement | null) => { refs.current[key] = el; }, []);
  const check = useCallback((rules: RequiredRule[]) => {
    const missing = rules.filter((r) => (r.ok === undefined ? isBlank(r.value) : !r.ok));
    setErrors(Object.fromEntries(missing.map((r) => [r.key, r.message])));
    if (!missing.length) return true;
    const first = missing[0].key;
    // deferred: the field may only appear after this render (e.g. switching to the tab that holds it)
    setTimeout(() => {
      const el = refs.current[first];
      // prefer something typeable inside a wrapper (e.g. the date input under the preset chips), else its first button
      const target = el?.matches(FOCUSABLE) ? el : el?.querySelector<HTMLElement>(TYPABLE) ?? el?.querySelector<HTMLElement>(FOCUSABLE);
      target?.focus();
      target?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    }, 0);
    return false;
  }, []);
  const touch = useCallback((key: string, value: unknown) => {
    if (isBlank(value)) return;
    setErrors((e) => { if (!(key in e)) return e; const rest = { ...e }; delete rest[key]; return rest; });
  }, []);
  const reset = useCallback(() => setErrors({}), []);
  return { errors, check, touch, reset, reg };
}
export function Checkbox({ label, checked, onChange }: { label?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] [@media(pointer:coarse)]:min-h-11">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--color-navy)]" />{label}
    </label>
  );
}

export function Card({ className, children, title, action }: { className?: string; children: React.ReactNode; title?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className={cn("rounded-[16px] border border-line bg-card p-5 shadow-[0_1px_2px_rgba(10,31,68,.04)]", className)}>
      {(title || action) && <div className="mb-4 flex items-center justify-between gap-3"><h3 className="text-[20px] text-navy">{title}</h3>{action}</div>}
      {children}
    </section>
  );
}

const BADGE: Record<string, string> = {
  new: "bg-blue-50 text-blue-700", contacted: "bg-indigo-50 text-indigo-700", qualified: "bg-violet-50 text-violet-700",
  quote_sent: "bg-amber-50 text-amber-800", negotiation: "bg-orange-50 text-orange-700", booking_requested: "bg-teal-50 text-teal-700",
  won: "bg-green-50 text-green-700", lost: "bg-red-50 text-red-700", on_hold: "bg-zinc-100 text-zinc-700", future_trip: "bg-sky-50 text-sky-700",
  published: "bg-green-50 text-green-700", draft: "bg-zinc-100 text-zinc-700", archived: "bg-red-50 text-red-700", sent: "bg-amber-50 text-amber-800",
};
export function Badge({ children, tone, className }: { children: React.ReactNode; tone?: string; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold", BADGE[tone ?? ""] ?? "bg-sand text-navy", className)}>{children}</span>;
}

export function Table({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto rounded-[14px] border border-line bg-white"><table className="w-full text-left text-[13px]">{children}</table></div>;
}
export const Th = ({ children, className }: { children?: React.ReactNode; className?: string }) => <th className={cn("border-b border-line bg-sand/60 px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted", className)}>{children}</th>;
export const Td = ({ children, className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => <td {...p} className={cn("border-b border-line/70 px-3 py-2.5 align-middle", className)}>{children}</td>;

export function Dialog({ open, onClose, title, children, wide, dirty }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean;
  /** unsaved input inside: backdrop clicks are ignored and Esc / × ask before throwing the changes away */ dirty?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const requestClose = useRef(() => {});
  requestClose.current = () => (dirty ? setAsking(true) : onClose());
  useEffect(() => { if (!open) setAsking(false); }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); requestClose.current(); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    // keyboard users land inside the dialog (first field, else the close button) and go back where they were on close
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>("[data-autofocus], input:not([type=hidden]):not([disabled]), textarea, select, button:not([aria-label=Close])");
    (first ?? box.current?.querySelector<HTMLElement>("button"))?.focus();
    return () => before?.focus?.();
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-night/50 p-3 backdrop-blur-sm sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && !dirty && onClose()}>
      <div ref={box} role="dialog" aria-modal aria-label={title} className={cn("relative max-h-[92vh] w-full overflow-y-auto rounded-[18px] bg-white p-5 shadow-2xl sm:p-6", wide ? "max-w-4xl" : "max-w-lg")}>
        <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-[22px] leading-tight text-navy sm:text-[24px]">{title}</h2>
          <button onClick={() => requestClose.current()} aria-label="Close" className="grid place-items-center rounded-lg p-1 hover:bg-sand [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"><X className="h-5 w-5" /></button></div>
        {asking && (
          <div role="alertdialog" aria-label="Discard changes?" className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-2 rounded-[12px] border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            <p className="min-w-[160px] flex-1 font-bold">Close without saving? Your changes will be lost.</p>
            <Button size="sm" variant="outline" data-autofocus onClick={() => setAsking(false)}>Keep editing</Button>
            <Button size="sm" variant="destructive" onClick={() => { setAsking(false); onClose(); }}>Discard</Button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/** Replaces window.confirm(): plain-English warning + one obvious button; the button shows a spinner while working. */
export function ConfirmDialog({ open, title, children, confirmLabel = "Delete", destructive = true, onConfirm, onClose }: {
  open: boolean; title: string; children?: React.ReactNode; confirmLabel?: string; destructive?: boolean;
  onConfirm: () => Promise<unknown> | void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  return (
    <Dialog open={open} onClose={() => !busy && onClose()} title={title}>
      <div className="text-[14px] text-ink">{children}</div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={busy} data-autofocus>Cancel</Button>
        <Button variant={destructive ? "destructive" : "default"} loading={busy} onClick={async () => {
          if (lock.current) return; lock.current = true; setBusy(true);
          try { await onConfirm(); } finally { lock.current = false; setBusy(false); }
        }}>{confirmLabel}</Button>
      </div>
    </Dialog>
  );
}

/** Pill toggle used for quick choices (filters, presets, inclusions). */
export function Chip({ on, onClick, children, className, ...p }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} {...p}
      className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-60 [@media(pointer:coarse)]:min-h-11", on ? "bg-navy text-ivory" : "bg-white text-navy ring-1 ring-line hover:bg-sand", className)}>
      {children}
    </button>
  );
}

/** Free-text list as removable chips: type and press Enter or comma (e.g. departure cities, supplier destinations). */
export function ChipsInput({ value, onChange, placeholder, label }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; label?: string }) {
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(",").map((s) => s.trim()).filter(Boolean).filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    if (parts.length) onChange([...value, ...parts]);
    setText("");
  };
  return (
    <div className="flex min-h-10 w-full flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-white px-2 py-1.5 focus-within:border-gold focus-within:ring-2 focus-within:ring-gold/20">
      {value.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-full bg-sand px-2.5 py-0.5 text-[12px] font-bold text-navy">{v}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="rounded-full hover:text-red-700"><X className="h-3 w-3" /></button></span>
      ))}
      <input value={text} aria-label={label ?? placeholder} placeholder={value.length ? "" : placeholder} onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); add(text); }
          else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => text.trim() && add(text)} className="min-w-[120px] flex-1 bg-transparent px-1 text-[14px] outline-none" />
    </div>
  );
}

/** Small grey skeleton rows for list loading states. */
export function SkeletonRows({ rows = 5 }: { rows?: number }) {
  return <div className="space-y-2" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-12 animate-pulse rounded-[12px] bg-sand/80" />)}</div>;
}

export function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto rounded-[12px] bg-sand p-1">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={cn("whitespace-nowrap rounded-[9px] px-3 py-1.5 text-[13px] font-bold [@media(pointer:coarse)]:min-h-11", value === t.key ? "bg-white text-navy shadow-sm" : "text-muted hover:text-navy")}>{t.label}</button>
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="rounded-[14px] border border-dashed border-line bg-white/60 p-6 text-center sm:p-10"><p className="font-serif text-[22px] text-navy">{title}</p><div className="mt-2 text-muted">{children}</div></div>;
}
/** After this long a request is probably a cold start (free Render instance waking up). */
export const SLOW_MS = 4000;
export const WAKING_TEXT = "Waking the server — this can take up to a minute the first time…";
export function Spinner({ slowHint }: { slowHint?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { if (!slowHint) return; const t = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(t); }, [slowHint]);
  return <div className="grid place-items-center gap-3 p-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-gold" />{slow && <p className="max-w-xs text-[13px] text-muted">{WAKING_TEXT}</p>}</div>;
}
export function ErrorBox({ error }: { error: unknown }) {
  return <div role="alert" className="rounded-[12px] bg-red-50 p-4 text-[13px] text-red-700">{(error as Error)?.message ?? "Something went wrong"}</div>;
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="mt-3 flex items-center justify-between text-[12px] text-muted">
      <span>{total} record{total === 1 ? "" : "s"}</span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <span>Page {page} of {pages}</span>
        <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-[34px] leading-none text-navy">{title}</h1>{subtitle && <p className="mt-1.5 text-muted">{subtitle}</p>}</div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
