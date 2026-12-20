"use client";
/* shadcn/ui-style primitives on the Apexora tokens. Owned code — edit freely. (Add more with `npx shadcn add` on your PC.) */
import { forwardRef, useEffect } from "react";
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
        size === "sm" ? "h-8 px-3 text-[12px]" : size === "icon" ? "h-9 w-9" : "h-10 px-4 text-[13px]", btn[variant], className)}>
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
export function Field({ label, hint, children, className }: { label: string; hint?: string; children: React.ReactNode; className?: string }) {
  return <label className={cn("block", className)}><Label hint={hint}>{label}</Label>{children}</label>;
}
export function Checkbox({ label, checked, onChange }: { label?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[13px]">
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

export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-night/50 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={title} className={cn("max-h-[92vh] w-full overflow-y-auto rounded-[18px] bg-white p-6 shadow-2xl", wide ? "max-w-4xl" : "max-w-lg")}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-[24px] text-navy">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 hover:bg-sand"><X className="h-5 w-5" /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto rounded-[12px] bg-sand p-1">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={cn("whitespace-nowrap rounded-[9px] px-3 py-1.5 text-[13px] font-bold", value === t.key ? "bg-white text-navy shadow-sm" : "text-muted hover:text-navy")}>{t.label}</button>
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="rounded-[14px] border border-dashed border-line bg-white/60 p-10 text-center"><p className="font-serif text-[22px] text-navy">{title}</p><div className="mt-2 text-muted">{children}</div></div>;
}
export function Spinner() { return <div className="grid place-items-center p-10"><Loader2 className="h-6 w-6 animate-spin text-gold" /></div>; }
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
