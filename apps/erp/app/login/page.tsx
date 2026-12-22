"use client";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAuth } from "@/lib/auth";
import { Button, Checkbox, Field, Input, SLOW_MS, WAKING_TEXT } from "@/components/ui";

function SlowNote() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), SLOW_MS); return () => clearTimeout(t); }, []);
  return slow ? <p role="status" className="text-center text-[13px] text-muted">{WAKING_TEXT}</p> : null;
}

function LoginForm() {
  const { login, session, loading } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get("next") || "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!loading && session) router.replace(next); }, [loading, session, next, router]);

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-night lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_40%_40%,#13305F,transparent)]" />
        <div className="relative flex h-full flex-col justify-between p-14 text-ivory">
          <img src="/brand/logo.png" alt="Apexora Holidays" className="w-56" />
          <div><p className="font-serif text-[52px] leading-none">Every enquiry,<br />beautifully handled.</p><p className="mt-4 text-[#B9C2D3]">Leads, quotes, itineraries and the website — in one place.</p></div>
        </div>
      </div>
      <div className="grid place-items-center p-6">
        <form className="w-full max-w-sm space-y-4" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setErr(null);
          try { await login(email, password, remember); router.replace(next); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
        }}>
          <h1 className="text-[40px] text-navy">Sign in</h1>
          <p className="text-muted">Apexora ERP — staff access only.</p>
          <Field label="Email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Checkbox label="Keep me signed in for 30 days" checked={remember} onChange={setRemember} />
          {err && <p role="alert" className="rounded-[10px] bg-red-50 p-3 text-[13px] text-red-700">{err}</p>}
          <Button className="w-full" loading={busy}>Sign in</Button>
          {busy && <SlowNote />}
        </form>
      </div>
    </div>
  );
}
export default function Login() { return <Suspense><LoginForm /></Suspense>; }
