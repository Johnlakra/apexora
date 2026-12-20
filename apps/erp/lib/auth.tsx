"use client";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Ability } from "./ability";
import { api, refreshSession, setAccessToken, setSessionListener, type Session } from "./api";

type Ctx = { session: Session | null; ability: Ability; loading: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<void>; logout: () => Promise<void> };
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    setSessionListener(setSession);
    refreshSession().finally(() => setLoading(false));
    // refresh a minute before the access token expires
    const t = setInterval(() => { if (document.visibilityState === "visible") refreshSession(); }, 13 * 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const value = useMemo<Ctx>(() => ({
    session, loading,
    ability: new Ability(session?.permissions, session?.superuser, session?.scopes),
    async login(email, password, remember) {
      const s = await api<Session>("/v1/auth/login", { method: "POST", json: { email, password, remember } });
      setAccessToken(s.access_token); setSession(s);
    },
    async logout() {
      await api("/v1/auth/logout", { method: "POST" }).catch(() => {});
      setAccessToken(null); setSession(null); router.replace("/login");
    },
  }), [session, loading, router]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth outside AuthProvider");
  return c;
}

export function Can({ I, a, children, fallback = null }: { I: Parameters<Ability["can"]>[0]; a: string; children: React.ReactNode; fallback?: React.ReactNode }) {
  return useAuth().ability.can(I, a) ? <>{children}</> : <>{fallback}</>;
}
