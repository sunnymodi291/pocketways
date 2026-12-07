"use client";

import { AlertTriangle, BellRing, Building2, Link2, MapPin, Plus, Sparkles, UserPlus, Users, Vote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Catalog } from "@/lib/catalog-store";
import { gaps, type Item } from "./fields";
import { FixDishes } from "./fix-dishes";
import { TrendingPreview, type Prefill, type Trending } from "./trending";
import { Bars, EmptyState, StatCard } from "./ui";

export type Overview = {
  counts: { users: number; polls: number; votes: number; shares: number; reminders: number; splits: number; destinations: number };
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
const ICON: Record<string, typeof Users> = { user: UserPlus, share: Link2, poll: Vote, reminder: BellRing };

export function OverviewSection({ catalog, data, go, tr, onDestinations }: { catalog: Catalog; data: Overview | null; go: Go; tr: Trending; onDestinations: (items: Item[]) => void }) {
  const c = data?.counts;
  const weekLabels = Array.from({ length: 8 }, (_, i) => (i === 7 ? "Now" : `-${7 - i}w`));
  const thisWeek = data?.signups?.[7] ?? 0;
  const needs = (catalog.destinations as unknown as Item[]).filter((d) => gaps("destination", d).length);
  const noAirport = (catalog.origins as unknown as Item[]).filter((o) => !o.iata);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={MapPin} label="Destinations" value={catalog.destinations.length} note={`${catalog.origins.length} home cities · ${catalog.vibes.length} vibes`} onClick={() => go("destinations")} />
        <StatCard icon={Users} label="Users" value={c ? c.users : <Skeleton className="h-8 w-14" />} note={c ? `${thisWeek} joined this week` : ""} onClick={() => go("users")} />
        <StatCard icon={Link2} label="Shared trips" value={c ? c.shares : <Skeleton className="h-8 w-14" />} note="public trip pages" onClick={() => go("shares")} />
        <StatCard icon={Vote} label="Polls" value={c ? c.polls : <Skeleton className="h-8 w-14" />} note={c ? `${c.votes} votes · ${c.reminders} reminders set` : ""} onClick={() => go("polls")} />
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

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-warn" /> Content that needs attention</h3>
          {needs.length === 0 && noAirport.length === 0 ? (
            <EmptyState icon={Sparkles} title="Everything looks complete" text="Every destination has what the app needs." />
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {needs.slice(0, 6).map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0"><b className="font-medium">{String(d.name)}</b> <span className="text-muted-foreground">· {gaps("destination", d)[0]}{gaps("destination", d).length > 1 ? ` +${gaps("destination", d).length - 1} more` : ""}</span></span>
                </li>
              ))}
              {needs.length > 6 && <li className="py-2 text-xs text-muted-foreground">and {needs.length - 6} more</li>}
              {noAirport.length > 0 && <li className="py-2 text-sm text-muted-foreground">{noAirport.length} home {noAirport.length === 1 ? "city has" : "cities have"} no airport code</li>}
            </ul>
          )}
          {needs.length > 0 && <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => go("destinations", { filter: "attention" })}>Review them</Button>}
          <div className="mt-3"><FixDishes destinations={catalog.destinations as unknown as Item[]} onUpdated={onDestinations} /></div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold">Latest activity</h3>
          {!data ? (
            <div className="mt-3 space-y-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
          ) : data.activity.length === 0 ? (
            <EmptyState icon={Users} title="Nothing yet" text="Sign-ups, shared trips, polls and reminders show up here." />
          ) : (
            <ul className="mt-3 space-y-1">
              {data.activity.map((a, i) => {
                const I = ICON[a.type] ?? Users;
                return (
                  <li key={i} className="flex items-center gap-3 rounded-lg px-1 py-1.5 text-sm">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-primary"><I className="size-4" /></span>
                    <span className="min-w-0 flex-1 truncate">{a.text}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{ago(a.at)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}