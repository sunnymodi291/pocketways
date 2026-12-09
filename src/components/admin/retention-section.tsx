"use client";

import { MousePointerClick, Repeat, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Retention } from "@/lib/retention";
import { cn } from "@/lib/utils";
import { ClearData } from "./clear-data";
import { EmptyState } from "./ui";

type Resp = Retention & { capped: boolean };
const pct = (v: number) => (v === 0 ? "0%" : v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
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
  const maxWeekly = Math.max(1, ...d.weekly.map((w) => w.active));
  const { engaged, light } = d.byFirstVisit;

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><ClearData onCleared={() => { cache = null; setD(null); setNonce((n) => n + 1); }} /></div>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="Devices followed" value={String(d.devices)} sub="people who pressed Allow" />
        <Tile label="Back the next week" value={d.week1 === null ? "-" : pct(d.week1)} sub={d.week1 === null ? "needs a cohort a week old" : "of new devices return"} good={d.week1 !== null && d.week1 >= 20} />
        <Tile label="Active this week" value={String(d.weekly[d.weekly.length - 1]?.active ?? 0)} sub={`${d.weekly[d.weekly.length - 1]?.returning ?? 0} returning, ${d.weekly[d.weekly.length - 1]?.fresh ?? 0} new`} />
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3"><b className="text-sm">Cohorts</b><span className="ml-2 text-xs text-muted-foreground">each row: devices first seen that week, and the share back in each later week</span></header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2 text-left font-semibold">First seen</th>
                <th className="px-2 py-2 text-right font-semibold">Devices</th>
                {Array.from({ length: cols }, (_, i) => <th key={i} className="px-1 py-2 text-center font-semibold">{i === 0 ? "Week 0" : `+${i}`}</th>)}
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
                          <span className={cn("inline-block min-w-12 rounded-md px-1.5 py-1 text-xs font-semibold tabular-nums", v >= 50 ? "text-white" : "text-foreground")} style={{ background: `color-mix(in oklab, var(--primary) ${Math.round(Math.max(6, v) * 0.9)}%, transparent)` }} title={`${c.counts[i]} of ${c.size} devices`}>{pct(v)}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">Week 0 is the week a device was first seen (always 100%). The current week is still in progress, so its number is lower than it will end up.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <b className="text-sm">New and returning devices per week</b>
          <div className="mt-3 flex h-36 items-end gap-1.5" role="img" aria-label="Active devices per week, split into new and returning">
            {d.weekly.map((w) => (
              <div key={w.start} className="group flex h-full flex-1 flex-col justify-end" title={`${short(w.start)}: ${w.fresh} new, ${w.returning} returning`}>
                <div className="rounded-t-sm bg-good" style={{ height: `${(w.returning / maxWeekly) * 100}%`, minHeight: w.returning ? 2 : 0 }} />
                <div className={cn("bg-primary", !w.returning && "rounded-t-sm")} style={{ height: `${(w.fresh / maxWeekly) * 100}%`, minHeight: w.fresh ? 2 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-primary" /> New</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-good" /> Returning</span><span className="ml-auto">{short(d.weekly[0].start)} to now</span></div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <b className="flex items-center gap-2 text-sm"><MousePointerClick className="size-4 text-primary" /> Does doing more on the first visit bring people back?</b>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Compare label="Clicked 3+ things" size={engaged.size} week1={engaged.week1} />
            <Compare label="Clicked fewer" size={light.size} week1={light.week1} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Share of each group that came back the week after their first visit. If the first group is much higher, getting people to try things early is what to work on.</p>
        </section>
      </div>
      {d.capped && <p className="px-1 text-xs text-muted-foreground">Showing the most recent part of a very busy period.</p>}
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

function Compare({ label, size, week1 }: { label: string; size: number; week1: number | null }) {
  return (
    <div className="rounded-lg bg-surface-2/60 p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <b className="mt-1 block text-2xl leading-none font-semibold tabular-nums">{week1 === null ? "-" : pct(week1)}</b>
      <span className="mt-1.5 block text-xs text-muted-foreground tabular-nums">{size} {size === 1 ? "device" : "devices"}</span>
    </div>
  );
}
