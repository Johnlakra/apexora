"use client";
import { useAuth } from "@/lib/auth";
import { Empty } from "@/components/ui";
import type { Action } from "@/lib/ability";

export default function Guard({ module, action = "list", children }: { module: string; action?: Action; children: React.ReactNode }) {
  const { ability } = useAuth();
  if (!ability.can(action, module)) return <Empty title="No access">Your role doesn&apos;t include this section. Ask an administrator if you need it.</Empty>;
  return <>{children}</>;
}
