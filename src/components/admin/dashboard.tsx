"use client";

import { BellRing, Building2, LayoutDashboard, Link2, MapPin, Sparkles, Users, Vote } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Catalog } from "@/lib/catalog-store";
import { cn } from "@/lib/utils";
import { ContentEditor } from "./content-editor";
import { DataSectionView, type DataSection } from "./data-section";
import type { Item } from "./fields";

type Key = "overview" | "destinations" | "origins" | "vibes" | DataSection;
const NAV: { group: string; items: { key: Key; label: string; icon: typeof Users }[] }[] = [
  { group: "", items: [{ key: "overview", label: "Overview", icon: LayoutDashboard }] },
  { group: "Content", items: [
    { key: "destinations", label: "Destinations", icon: MapPin },
    { key: "origins", label: "Home cities", icon: Building2 },
    { key: "vibes", label: "Vibes", icon: Sparkles },
  ] },
  { group: "People and activity", items: [
    { key: "users", label: "Users", icon: Users },
    { key: "polls", label: "Polls", icon: Vote },
    { key: "shares", label: "Shared links", icon: Link2 },
    { key: "reminders", label: "Reminders", icon: BellRing },
  ] },
];
const ALL = NAV.flatMap((g) => g.items);
type Counts = { users: number; polls: number; votes: number; shares: number; reminders: number; destinations: number; catalogItems: number; syncedAccounts: number };

function Overview({ catalog, go }: { catalog: Catalog; go: (k: Key) => void }) {
  const [c, setC] = useState<Counts | null>(null);
  useEffect(() => { fetch("/api/admin/data?section=overview").then((r) => (r.ok ? r.json() : null)).then((d) => setC(d?.counts ?? null)).catch(() => setC(null)); }, []);
  const cards: { key: Key; label: string; n: number | undefined; note: string }[] = [
    { key: "destinations", label: "Destinations", n: catalog.destinations.length, note: "shown in the planner and guides" },
    { key: "origins", label: "Home cities", n: catalog.origins.length, note: "places people start from" },
    { key: "vibes", label: "Vibes", n: catalog.vibes.length, note: "filter chips" },
    { key: "users", label: "Users", n: c?.users, note: "signed in with Google" },
    { key: "polls", label: "Polls", n: c?.polls, note: c ? `${c.votes} votes in total` : "" },
    { key: "shares", label: "Shared links", n: c?.shares, note: "public trip pages" },
    { key: "reminders", label: "Reminders", n: c?.reminders, note: "trip emails and fare alerts" },
  ];
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((x) => (
          <button key={x.key} type="button" onClick={() => go(x.key)} className="rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-primary">
            <span className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase">{x.label}</span>
            <b className="mt-1 block text-3xl font-semibold">{x.n === undefined ? <Skeleton className="mt-1 h-8 w-14" /> : x.n}</b>
            <span className="mt-1 block text-xs text-muted-foreground">{x.note}</span>
          </button>
        ))}
      </div>
      <div className="mt-5 rounded-xl border border-line bg-surface p-4 text-sm text-muted-foreground">
        <b className="block text-foreground">How this works</b>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Destinations, home cities and vibes are edited here. Changes are checked, saved and live on the site within a few minutes.</li>
          <li>Users, polls, shared links and reminders are what people created. You can look at them and delete them. Deleting a user also removes their saved trips, reminders and share links.</li>
          <li>Only people whose email is in the ADMIN_EMAILS setting can open this page. To everyone else it looks like a page that does not exist.</li>
        </ul>
      </div>
    </div>
  );
}

/** The admin dashboard: everything in the database, in one place, without opening the database. */
export function AdminDashboard({ initial }: { initial: Catalog }) {
  const [catalog, setCatalog] = useState(initial);
  const [key, setKey] = useState<Key>("overview");
  useEffect(() => { // eslint-disable-line react-hooks/set-state-in-effect
    const h = location.hash.slice(1) as Key;
    if (ALL.some((i) => i.key === h)) setKey(h);
  }, []);
  const go = (k: Key) => { setKey(k); history.replaceState(null, "", `#${k}`); window.scrollTo({ top: 0 }); };
  const current = ALL.find((i) => i.key === key)!;

  return (
    <main id="main" className="mx-auto max-w-7xl px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Admin dashboard</h1>
        <Link href="/" className="text-sm font-medium text-primary hover:underline">Back to the planner</Link>
      </div>
      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <nav aria-label="Admin sections" className="md:sticky md:top-4 md:self-start">
          <ul className="flex gap-1 overflow-x-auto md:flex-col md:gap-0.5">
            {NAV.map((g) => (
              <li key={g.group || "top"} className="contents md:block">
                {g.group && <span className="mt-3 mb-1 hidden px-3 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase md:block">{g.group}</span>}
                <ul className="contents md:flex md:flex-col md:gap-0.5">
                  {g.items.map((i) => (
                    <li key={i.key}>
                      <button type="button" onClick={() => go(i.key)} aria-current={i.key === key ? "page" : undefined}
                        className={cn("flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors hover:bg-surface-2", i.key === key ? "bg-surface-2 text-primary" : "text-muted-foreground hover:text-foreground")}>
                        <i.icon className="size-4" /> {i.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <h2 className="mb-3 text-base font-semibold">{current.label}</h2>
          {key === "overview" && <Overview catalog={catalog} go={go} />}
          {key === "destinations" && <ContentEditor key="d" kind="destination" items={catalog.destinations as unknown as Item[]} onChange={(n) => setCatalog({ ...catalog, destinations: n as never })} />}
          {key === "origins" && <ContentEditor key="o" kind="origin" items={catalog.origins as unknown as Item[]} onChange={(n) => setCatalog({ ...catalog, origins: n as never })} />}
          {key === "vibes" && <ContentEditor key="v" kind="vibe" items={catalog.vibes as unknown as Item[]} onChange={(n) => setCatalog({ ...catalog, vibes: n as never })} />}
          {(key === "users" || key === "polls" || key === "shares" || key === "reminders") && <DataSectionView key={key} section={key} />}
        </div>
      </div>
    </main>
  );
}