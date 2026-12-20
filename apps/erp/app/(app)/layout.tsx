"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, ExternalLink } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { NAV } from "@/lib/nav";
import { cn, WEB_URL } from "@/lib/utils";
import { Spinner } from "@/components/ui";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { session, loading, ability, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!loading && !session) router.replace(`/login?next=${encodeURIComponent(path)}`); }, [loading, session, path, router]);
  useEffect(() => setOpen(false), [path]);
  if (loading || !session) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;

  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => ability.can("list", i.module) || ability.can("view", i.module)) })).filter((g) => g.items.length);
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      <aside className={cn("fixed inset-y-0 left-0 z-40 w-[256px] -translate-x-full overflow-y-auto bg-night text-[#B9C2D3] transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0", open && "translate-x-0")}>
        <div className="flex items-center gap-2 px-5 py-5">
          <img src="/brand/mark.png" alt="" className="h-8" />
          <span className="font-serif text-[22px] text-ivory">Apexora <span className="text-[10px] tracking-[0.3em] text-gold2">ERP</span></span>
        </div>
        <nav className="px-3 pb-6" aria-label="ERP">
          {groups.map((g) => (
            <div key={g.group} className="mt-4">
              <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.22em] text-gold/80">{g.group}</p>
              {g.items.map((i) => (
                <Link key={i.href} href={i.href} className={cn("flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13px] hover:bg-white/5 hover:text-ivory", active(i.href) && "bg-white/10 text-ivory")}>
                  <i.icon className="h-4 w-4" />{i.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-night/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-background/90 px-4 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 hover:bg-sand lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <a href={WEB_URL} target="_blank" rel="noreferrer" className="hidden items-center gap-1 text-[12px] font-bold text-muted hover:text-navy sm:flex">View website <ExternalLink className="h-3.5 w-3.5" /></a>
          <div className="flex items-center gap-3">
            <div className="text-right leading-tight"><p className="text-[13px] font-bold">{session.user.name}</p><p className="text-[11px] text-muted">{session.user.roles.map((r) => r.name).join(", ")}</p></div>
            <button onClick={logout} className="rounded-lg p-2 hover:bg-sand" aria-label="Sign out" title="Sign out"><LogOut className="h-4 w-4" /></button>
          </div>
        </header>
        <main className="p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
