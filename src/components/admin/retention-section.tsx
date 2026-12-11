"use client";

import { Info, MousePointerClick, Repeat, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Retention } from "@/lib/retention";
import { cn } from "@/lib/utils";
import { LEGAL } from "@/lib/legal-config";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { anim, ColumnChart, DonutChart, NoData } from "@/components/charts";
import { ClearData } from "./clear-data";
import { EmptyState } from "./ui";

type Resp = Retention & { capped: boolean };
const pct = (v: number) => (v === 0 ? "0%" : v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
const plus = (d: string, days: number) => new Date(Date.parse(d + "T00:00:00Z") + days * 864e5).toISOString().slice(0, 10);
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
let cache: Resp | null = null;

/**
 * Do people come back? Devices are grouped into cohorts by the week they were first seen, and each row shows the share
 * that returned in each later week. Only devices that pressed Allow have the random id this needs.
 */
export function RetentionSection() {
  const [d, setD] = useState<Resp | null | false>(cache);
  const [err, setErr] = useState("");
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/retention")
      .then(async (r): Promise<Resp | false> => { if (r.ok) return (await r.json()) as Resp; setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? ""); return false; })
      .then((j) => { if (j) cache = j; if (live) setD(j); })
      .catch(() => live && setD(false));
    return () => { live = false; };
  }, [nonce]);

  if (d === null) return <div className="space-y-4"><div className="grid grid-cols-2 gap-3 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div><Skeleton className="h-72 rounded-xl" /></div>;
  if (d === false) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={Repeat} title="Couldn't load retention" text={err || "Check that the database is connected, then reload."} /></div>;
  if (!d.devices) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={Users} title="No returning-visitor data yet" text="Retention follows devices that pressed Allow on the notice, because only those get a random device id. It fills in as people allow it and come back over the next weeks." /></div>;

  const cols = Math.max(2, ...d.cohorts.map((c) => c.retained.filter((x) => x !== null).length));
  const vd = d.visitDays ?? { one: 0, two: 0, many: 0 }; // a reply cached before this chart existed has no counts
  const maxWeekly = Math.max(1, ...d.weekly.map((w) => w.active));
  const { engaged, light } = d.byFirstVisit;
  const last = d.weekly[d.weekly.length - 1];
  const oldest = d.cohorts[0];
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" title="Only browsers that pressed Allow on the notice are followed, so these numbers are lower than real traffic. Weeks start on Monday. Only the last 30 days are kept.">
          <Info className="size-3.5" /> Counts browsers that pressed Allow · last {LEGAL.visitRetentionDays} days
        </p>
        <ClearData onCleared={() => { cache = null; setD(null); setNonce((n) => n + 1); }} />
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="Devices followed" value={String(d.devices)} sub={`since ${short(oldest.start)}`} />
        <Tile label="Back next week" value={d.week1 === null ? "-" : pct(d.week1)} sub={d.week1 === null ? `first result ${short(plus(oldest.start, 7))}` : "of new devices"} good={d.week1 !== null && d.week1 >= 20} />
        <Tile label="Active this week" value={String(last?.active ?? 0)} sub={`${last?.fresh ?? 0} new · ${last?.returning ?? 0} returning`} />
      </section>

      {d.visitDays && <section className="rounded-xl border border-line bg-surface p-4">
        <b className="text-sm">How often does each device visit?</b>
        <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-3">
          <div className="relative size-40 shrink-0">
            <DonutChart className="size-40" label="Devices by number of days visited" format={(n) => `${n} ${n === 1 ? "device" : "devices"}`} parts={[
              { name: "Visited 1 day only", value: vd.one, fill: "fill-muted-foreground" },
              { name: "Visited 2 days", value: vd.two, fill: "fill-primary/60" },
              { name: "Visited 3+ days", value: vd.many, fill: "fill-good" },
            ].filter((p) => p.value > 0)} />
            <span className="pointer-events-none absolute inset-0 grid place-items-center text-center"><span><b className="block text-2xl leading-none tabular-nums">{d.devices}</b><span className="text-[11px] text-muted-foreground">devices</span></span></span>
          </div>
          <ul className="min-w-0 flex-1 space-y-2 text-sm">
            {[["Visited 1 day only", vd.one, "bg-muted-foreground"], ["Visited 2 days", vd.two, "bg-primary/60"], ["Visited 3+ days", vd.many, "bg-good"]].map(([l, n, c]) => (
              <li key={String(l)} className="flex items-center gap-2.5"><i className={cn("size-2.5 rounded-sm", String(c))} /><span className="flex-1">{l}</span><b className="tabular-nums">{n}</b><span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{pct((Number(n) / Math.max(1, d.devices)) * 100)}</span></li>
            ))}
          </ul>
        </div>
      </section>}

      <section className="rounded-xl border border-line bg-surface">
        <header className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3"><b className="text-sm">Each week's new visitors</b><span className="text-xs text-muted-foreground">% who came back</span></header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2 text-left font-semibold">Week of</th>
                <th className="px-2 py-2 text-right font-semibold">New</th>
                {Array.from({ length: cols }, (_, i) => <th key={i} className="px-1 py-2 text-center font-semibold">{i === 0 ? "Week 1" : `Week ${i + 1}`}</th>)}
              </tr>
            </thead>
            <tbody>
              {d.cohorts.map((c) => (
                <tr key={c.start} className="border-b border-line last:border-0">
                  <td className="px-4 py-1.5 whitespace-nowrap"><b className="font-medium">{short(c.start)}</b></td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{c.size}</td>
                  {Array.from({ length: cols }, (_, i) => {
                    const v = c.retained[i];
                    return (
                      <td key={i} className="px-1 py-1.5 text-center">
                        {v === null || v === undefined ? <span className="text-muted-foreground/40">·</span> : (
                          <span className={cn("inline-block min-w-12 rounded-md px-1.5 py-1 text-xs font-semibold tabular-nums", v >= 50 ? "text-white" : "text-foreground")} style={{ background: `color-mix(in oklab, var(--primary) ${Math.round(Math.max(6, v) * 0.9)}%, transparent)` }} title={`${c.counts[i]} of ${c.size} devices`}>{pct(v)}<span className="block text-[10px] font-normal opacity-80">{c.counts[i]}/{c.size}</span></span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <b className="text-sm">Devices per week</b>
          {d.weekly.every((w) => !w.active) ? <NoData className="mt-3 h-44" /> : <div className="mt-3 h-44 w-full" role="img" aria-label="New and returning devices per week">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.weekly.map((w) => ({ label: short(w.start), New: w.fresh, Returning: w.returning }))} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                <Tooltip cursor={false} content={<WeekTip />} />
                <Bar dataKey="Returning" stackId="a" fill="var(--good)" {...anim()} />
                <Bar dataKey="New" stackId="a" fill="var(--primary)" radius={[3, 3, 0, 0]} {...anim()} />
              </BarChart>
            </ResponsiveContainer>
          </div>}
          <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-primary" /> New</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-good" /> Returning</span></div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <b className="flex items-center gap-2 text-sm"><MousePointerClick className="size-4 text-primary" /> First visit: did they click around?</b>
          <ColumnChart className="mt-3" height={170} unit="% came back" fills={["fill-primary", "fill-muted-foreground"]} data={[{ label: `3+ clicks (${engaged.size})`, n: Math.round(engaged.week1 ?? 0) }, { label: `Fewer (${light.size})`, n: Math.round(light.week1 ?? 0) }]} />
          <p className="mt-2 text-xs text-muted-foreground">% who came back the next week. Numbers in brackets are devices.</p>
        </section>
      </div>
      {d.capped && <p className="px-1 text-xs text-muted-foreground">Showing the most recent part of a very busy period.</p>}
    </div>
  );
}

/** Hover card for a week; nothing at all for a week with no devices. */
function WeekTip({ active, payload }: { active?: boolean; payload?: { payload?: { label: string; New: number; Returning: number } }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p || !(p.New + p.Returning)) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md">
      <span className="block text-muted-foreground">Week of {p.label}</span>
      <span className="block"><i className="mr-1.5 inline-block size-2 rounded-sm bg-primary" />{p.New} new</span>
      <span className="block"><i className="mr-1.5 inline-block size-2 rounded-sm bg-good" />{p.Returning} returning</span>
    </div>
  );
}

function Tile({ label, value, sub, good }: { label: string; value: string; sub: string; good?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
      <b className={cn("mt-1.5 block text-3xl leading-none font-semibold tabular-nums", good && "text-good")}>{value}</b>
      <span className="mt-2 block text-xs text-muted-foreground">{sub}</span>
    </div>
  );
}

