"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SOURCE_LABELS, STAGE_LABELS } from "@apexora/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Card, ErrorBox, PageHeader, SkeletonRows } from "@/components/ui";
import { TodayCard } from "@/components/tasks/TodayCard";
import { LaunchChecklist } from "@/components/dashboard/LaunchChecklist";

export default function Dashboard() {
  const { session, ability } = useAuth();
  const { data, error, isLoading } = useQuery({ queryKey: ["dashboard"], queryFn: () => api("/v1/dashboard/summary"), enabled: ability.can("view", "dashboard") });
  if (!ability.can("view", "dashboard")) return (
    <>
      <PageHeader title={`Welcome, ${session?.user.name.split(" ")[0]}`} subtitle="Use the menu to get started." />
      <div className="grid gap-4 xl:grid-cols-2"><TodayCard /><LaunchChecklist /></div>
    </>
  );
  const hello = `Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, ${session?.user.name.split(" ")[0]}`;
  // Today's reminders matter most on a call — show them first, without waiting for the stats
  if (isLoading || error) return (
    <>
      <PageHeader title={hello} />
      <TodayCard className="mb-4" />
      {error ? <ErrorBox error={error} /> : <SkeletonRows rows={4} />}
    </>
  );
  const max = Math.max(1, ...data.daily.map((d: any) => d.count));
  const kpis = [
    ["New today", data.new_today, "/leads"], ["New this week", data.new_week, "/leads"], ["Open leads", data.open, "/leads"],
    ["Follow-ups today", data.follow_ups_today, "/leads?follow_up=today"], ["Overdue", data.overdue, "/leads?follow_up=overdue"],
    ...(data.unassigned ? [["Unassigned", data.unassigned, "/leads?unassigned=1"]] : []), ["Conversion", `${data.conversion_rate}%`, "/leads?stage=won"],
  ] as [string, any, string][];
  return (
    <>
      <PageHeader title={hello}
        subtitle={ability.scope("leads") === "own" ? "Your leads at a glance" : "Everything coming in, at a glance"} />
      <TodayCard className="mb-4" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {kpis.map(([k, v, href]) => (
          <Link key={k} href={href} className={`rounded-[14px] border bg-white p-4 hover:border-gold ${k === "Overdue" && v > 0 ? "border-red-200" : "border-line"}`}>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">{k}</p><p className="mt-1 font-serif text-[34px] leading-none text-navy">{v}</p>
          </Link>
        ))}
      </div>
      <div className="mt-6 grid gap-4 xl:grid-cols-3">

        <LaunchChecklist className="xl:row-span-2" />
        <Card title="Enquiries — last 14 days" className="xl:col-span-2">
          <div className="flex h-44 items-end gap-1.5" role="img" aria-label="Daily enquiries chart">
            {data.daily.map((d: any) => (
              <div key={d.date} className="group flex flex-1 flex-col items-center gap-1">
                <span className="text-[10px] text-muted opacity-0 group-hover:opacity-100">{d.count}</span>
                <div className="w-full rounded-t-md bg-navy/85 group-hover:bg-gold" style={{ height: `${(d.count / max) * 140 + 2}px` }} />
                <span className="text-[9px] text-muted">{new Date(d.date).getDate()}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="By stage">
          <ul className="space-y-2">{Object.entries(data.by_stage).map(([k, v]: any) => (
            <li key={k} className="flex justify-between"><Link href={`/leads?stage=${k}`} className="hover:underline">{STAGE_LABELS[k] ?? k}</Link><b>{v}</b></li>))}</ul>
        </Card>
        <Card title="By source"><ul className="space-y-2">{Object.entries(data.by_source).map(([k, v]: any) => <li key={k} className="flex justify-between"><span>{SOURCE_LABELS[k] ?? k}</span><b>{v}</b></li>)}</ul></Card>
        <Card title="Top packages" className="xl:col-span-2"><ul className="space-y-2">{data.top_packages.map((p: any) => <li key={p.title} className="flex justify-between"><span>{p.title}</span><b>{p.leads} leads</b></li>)}</ul>
          {!data.top_packages.length && <p className="text-muted">No package enquiries yet.</p>}</Card>
      </div>
    </>
  );
}
