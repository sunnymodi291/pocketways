"use client";

import { useState } from "react";
import { AlertTriangle, BellRing, Building2, CheckCircle2, Link2, MapPin, Plus, Receipt, Sparkles, Ticket, UserPlus, Users, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Catalog } from "@/lib/catalog-store";
import { gaps, type Item } from "./fields";
import { FixDishes } from "./fix-dishes";
import { TrendingPreview, type Prefill, type Trending } from "./trending";
import { Bars, EmptyState, StatCard } from "./ui";

export type Overview = {
  counts: { users: number; polls: number; votes: number; shares: number; reminders: number; splits: number; hubs: number; destinations: number };
  signups: number[];
  activity: { type: string; text: string; at: number }[];
};
export type Go = (section: string, opts?: { filter?: string; prefill?: Prefill }) => void;

const ago = (ms: number) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} day${d === 1 ? "" : "s"} ago` : new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const ICON: Record<string, typeof Users> = { user: UserPlus, share: Link2, poll: Vote, reminder: BellRing, split: Receipt, booking: Ticket };

export function OverviewSection({ catalog, data, go, tr, onDestinations }: { catalog: Catalog; data: Overview | null; go: Go; tr: Trending; onDestinations: (items: Item[]) => void }) {
  const c = data?.counts;
  const weekLabels = Array.from({ length: 8 }, (_, i) => (i === 7 ? "Now" : `-${7 - i}w`));
  const thisWeek = data?.signups?.[7] ?? 0;
  const needs = (catalog.destinations as unknown as Item[]).filter((d) => gaps("destination", d).length);
  const noAirport = (catalog.origins as unknown as Item[]).filter((o) => !o.iata);
  const [moreActivity, setMoreActivity] = useState(false); // the feed shows a few lines until asked for more
  const SHOWN = 5;
  const feed = moreActivity ? (data?.activity ?? []) : (data?.activity ?? []).slice(0, SHOWN);
  const allGood = needs.length === 0 && noAirport.length === 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={MapPin} label="Destinations" value={catalog.destinations.length} note={`${catalog.origins.length} home cities · ${catalog.vibes.length} vibes`} onClick={() => go("destinations")} />
        <StatCard icon={Users} label="Users" value={c ? c.users : <Skeleton className="h-8 w-14" />} note={c ? `${thisWeek} joined this week` : ""} onClick={() => go("users")} />
        <StatCard icon={Link2} label="Shared trips" value={c ? c.shares : <Skeleton className="h-8 w-14" />} note="public trip pages" onClick={() => go("shares")} />
        <StatCard icon={Vote} label="Polls" value={c ? c.polls : <Skeleton className="h-8 w-14" />} note={c ? `${c.votes} votes cast` : ""} onClick={() => go("polls")} />
        <StatCard icon={Receipt} label="Split sheets" value={c ? c.splits : <Skeleton className="h-8 w-14" />} note="shared expense sheets" onClick={() => go("splits")} />
        <StatCard icon={Users} label="Group trips" value={c ? c.hubs : <Skeleton className="h-8 w-14" />} note="friends planning together" onClick={() => go("hubs")} />
        <StatCard icon={BellRing} label="Reminders" value={c ? c.reminders : <Skeleton className="h-8 w-14" />} note="trip reminders and fare alerts" onClick={() => go("reminders")} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-xl border border-line bg-surface p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold">New users per week</h3>
          <p className="mb-3 text-xs text-muted-foreground">People who signed in with Google, last 8 weeks</p>
          {data ? <Bars values={data.signups} labels={weekLabels} /> : <Skeleton className="h-28 w-full" />}
        </section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold">Quick actions</h3>
          <div className="mt-3 grid gap-2">
            <Button type="button" variant="outline" className="justify-start" onClick={() => go("destinations", { filter: "new" })}><Plus /> Add a destination</Button>
            <Button type="button" variant="outline" className="justify-start" onClick={() => go("origins", { filter: "new" })}><Building2 /> Add a home city</Button>
            <Button type="button" variant="outline" className="justify-start" onClick={() => go("vibes", { filter: "new" })}><Sparkles /> Add a vibe</Button>
          </div>
        </section>
      </div>

      <TrendingPreview tr={tr} onAdd={(p) => go("destinations", { filter: "new", prefill: p })} onAll={() => go("trending")} />

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold">{allGood ? <CheckCircle2 className="size-4 text-good" /> : <AlertTriangle className="size-4 text-warn" />} Content health</h3>
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", allGood ? "bg-good/15 text-good" : "bg-warn/15 text-warn")}>{allGood ? "All complete" : `${needs.length + noAirport.length} to fix`}</span>
          </div>

          <ul className="mt-4 space-y-4">
            {[
              { label: "Destinations complete", done: catalog.destinations.length - needs.length, total: catalog.destinations.length, go: needs.length ? () => go("destinations", { filter: "attention" }) : undefined },
              { label: "Home cities with an airport code", done: catalog.origins.length - noAirport.length, total: catalog.origins.length, go: noAirport.length ? () => go("origins") : undefined },
            ].map((r) => {
              const pct = r.total ? Math.round((r.done / r.total) * 100) : 100;
              return (
                <li key={r.label}>
                  <div className="flex items-baseline justify-between gap-3 text-sm"><span>{r.label}</span><b className="tabular-nums">{r.done}<span className="font-normal text-muted-foreground"> / {r.total}</span></b></div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={r.label} aria-valuemin={0} aria-valuemax={r.total} aria-valuenow={r.done}><i className={cn("block h-full rounded-full", pct === 100 ? "bg-good" : "bg-warn")} style={{ width: `${pct}%` }} /></div>
                  {r.go && <button type="button" onClick={r.go} className="mt-1.5 text-xs font-medium text-primary hover:underline">Review them</button>}
                </li>
              );
            })}
          </ul>

          {needs.length > 0 && (
            <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
              {needs.slice(0, 5).map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <b className="min-w-0 truncate font-medium">{String(d.name)}</b>
                  <span className="shrink-0 text-xs text-muted-foreground">{gaps("destination", d)[0]}{gaps("destination", d).length > 1 ? ` +${gaps("destination", d).length - 1}` : ""}</span>
                </li>
              ))}
              {needs.length > 5 && <li className="px-3 py-2 text-xs text-muted-foreground">and {needs.length - 5} more</li>}
            </ul>
          )}
          {allGood && <p className="mt-4 rounded-lg bg-good/10 px-3 py-2 text-sm text-good">Every destination has what the app needs.</p>}
          <div className="mt-4 border-t border-line pt-4"><FixDishes destinations={catalog.destinations as unknown as Item[]} onUpdated={onDestinations} /></div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="text-sm font-semibold">Latest activity</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Sign-ups and what people just made</p>
          {!data ? (
            <div className="mt-4 space-y-2"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
          ) : data.activity.length === 0 ? (
            <EmptyState icon={Users} title="Nothing yet" text="Sign-ups, shared trips, polls and reminders show up here." />
          ) : (
            <ol className="relative mt-4 space-y-0.5 before:absolute before:top-3 before:bottom-3 before:left-[17px] before:w-px before:bg-line">
              {feed.map((a, i) => {
                const I = ICON[a.type] ?? Users;
                return (
                  <li key={i} className="relative flex items-center gap-3 rounded-lg py-1.5 text-sm">
                    <span className="relative z-10 grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface text-primary"><I className="size-4" /></span>
                    <span className="min-w-0 flex-1 truncate">{a.text}</span>
                    <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground">{ago(a.at)}</span>
                  </li>
                );
              })}
            </ol>
          )}
          {data && data.activity.length > SHOWN && (
            <button type="button" onClick={() => setMoreActivity((v) => !v)} className="mt-3 w-full rounded-lg border border-line py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground">
              {moreActivity ? "Show less" : `Show ${data.activity.length - SHOWN} more`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}