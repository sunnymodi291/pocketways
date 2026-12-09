"use client";

import { ArrowDown, ArrowUp, Building2, ChevronLeft, ChevronRight, LayoutGrid, MapPin, Plus, Rows3, Search, Sparkles, Star, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { DestIcon, Dropdown, VibeIcon } from "@/components/kit";
import type { Destination } from "@/lib/types";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { gaps, type Item, type Kind } from "./fields";
import { ItemEditor, labelOf } from "./item-editor";
import type { Prefill } from "./trending";
import { FixDishes } from "./fix-dishes";
import { regionOf } from "./region";
import { Badge, ConfirmDialog, EmptyState, MonthStrip, Segmented } from "./ui";

const NAMES: Record<Kind, { one: string; many: string; add: string; icon: typeof MapPin }> = {
  destination: { one: "destination", many: "destinations", add: "Add destination", icon: MapPin },
  origin: { one: "city", many: "cities", add: "Add city", icon: Building2 },
  vibe: { one: "vibe", many: "vibes", add: "Add vibe", icon: Sparkles },
};
type Sort = { key: string; dir: 1 | -1 };
const FILTERS: Record<Kind, [string, string][]> = {
  destination: [["all", "All"], ["india", "In India"], ["abroad", "Abroad"], ["attention", "Needs attention"]],
  origin: [["all", "All"], ["attention", "Needs attention"]],
  vibe: [["all", "All"], ["unused", "Not used"]],
};
const perDay = (x: Item) => Math.round(Number(x.stay ?? 0) / 2 + Number(x.food ?? 0) + Number(x.act ?? 0));

/** A table of destinations, cities or vibes. Click a row to edit it in a panel that slides in. */
export function ContentSection({ kind, items, destinations, onChange, initialFilter, prefill, vibeIds, approval = false, mine, onSubmitted }: {
  kind: Kind; items: Item[]; destinations: Item[]; onChange: (next: Item[]) => void; initialFilter?: string; prefill?: Prefill; vibeIds?: string[];
  /** editors: saving sends the change to an admin instead of publishing it */ approval?: boolean;
  /** an editor's own waiting changes by item id, so reopening an item shows what they already sent */ mine?: Map<string, Item>; onSubmitted?: () => void;
}) {
  const n = NAMES[kind];
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState(initialFilter && FILTERS[kind].some(([k]) => k === initialFilter) ? initialFilter : "all");
  const [sort, setSort] = useState<Sort>({ key: "name", dir: 1 });
  const [editing, setEditing] = useState<{ item: Item | null; prefill?: Prefill } | null>(() => (initialFilter === "new" ? { item: null, prefill } : null)); // "new" comes from a quick action
  const [view, setView] = useState<"cards" | "table">("cards"); // destinations open as cards; the table is one click away
  const [dirty, setDirty] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);

  const used = useMemo(() => {
    const m = new Map<string, number>();
    if (kind === "vibe") for (const d of destinations) for (const t of (d.tags as string[]) ?? []) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  }, [kind, destinations]);
  /** vibe id to the names of the destinations that use it, for the cards */
  const usedBy = useMemo(() => {
    const m = new Map<string, string[]>();
    if (kind === "vibe") for (const d of destinations) for (const t of (d.tags as string[]) ?? []) m.set(t, [...(m.get(t) ?? []), String(d.name)]);
    return m;
  }, [kind, destinations]);
  const unusedCount = kind === "vibe" ? items.filter((x) => !used.get(x.id)).length : 0;

  const rows = useMemo(() => {
    const val = (x: Item): string | number => {
      switch (sort.key) {
        case "rating": return Number(x.rating ?? 0);
        case "cost": return perDay(x);
        case "region": return x.intl ? 1 : 0;
        case "iata": return String(x.iata ?? "");
        case "used": return used.get(x.id) ?? 0;
        default: return labelOf(kind, x).toLowerCase();
      }
    };
    return items
      .filter((x) => !q || `${labelOf(kind, x)} ${x.state ?? ""} ${x.country ?? ""} ${x.id}`.toLowerCase().includes(q.toLowerCase()))
      .filter((x) => filter === "all" || (filter === "india" && !x.intl) || (filter === "abroad" && !!x.intl) || (filter === "attention" && gaps(kind, x).length > 0) || (filter === "unused" && !used.get(x.id)))
      .sort((a, b) => { const A = val(a), B = val(b); return (A < B ? -1 : A > B ? 1 : 0) * sort.dir; });
  }, [items, q, filter, sort, kind, used]);

  // the list is cut into pages: back to page 1 whenever the search, filter, sort or page size changes
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(12);
  useEffect(() => setPage(1), [q, filter, sort, size, kind]);
  const last = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, last);
  const shown = rows.slice((cur - 1) * size, cur * size);

  const th = (key: string, label: string, cls?: string) => (
    <th className={cn("px-3 py-2.5 font-semibold", cls)} aria-sort={sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: 1 }))} className="inline-flex items-center gap-1 uppercase hover:text-foreground">
        {label}{sort.key === key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  );

  const close = () => { setEditing(null); setDirty(false); setAskDiscard(false); };
  const requestClose = () => (dirty ? setAskDiscard(true) : close());
  const saved = (item: Item) => { onChange(items.some((x) => x.id === item.id) ? items.map((x) => (x.id === item.id ? item : x)) : [...items, item]); close(); };
  const submitted = () => { close(); onSubmitted?.(); };
  const open = (x: Item) => setEditing({ item: mine?.get(x.id) ?? x });
  const deleted = (id: string) => { onChange(items.filter((x) => x.id !== id)); close(); };
  const attention = items.filter((x) => gaps(kind, x).length).length;
  const cards = view === "cards";
  type Tile = [label: string, value: string, note: string, go?: () => void];
  const stats = useMemo((): Tile[] => {
    if (kind === "destination") {
      const rated = items.filter((x) => Number(x.rating ?? 0) > 0);
      const avg = rated.length ? rated.reduce((t, x) => t + Number(x.rating), 0) / rated.length : 0;
      return [
        ["Destinations", String(items.length), `${items.filter((x) => !x.intl).length} in India · ${items.filter((x) => !!x.intl).length} abroad`],
        ["Average rating", avg ? avg.toFixed(1) : "None", "across rated places"],
        ["Per day, average", items.length ? "₹" + Math.round(items.reduce((t, x) => t + perDay(x), 0) / items.length).toLocaleString("en-IN") : "None", "stay, food and activities"],
        ["Need attention", String(attention), attention ? "tap to see them" : "everything is complete", attention ? () => setFilter("attention") : undefined],
      ];
    }
    if (kind === "origin") {
      const withCode = items.filter((x) => x.iata).length;
      return [
        ["Cities", String(items.length), "to start from"],
        ["With an airport", `${withCode}/${items.length}`, items.length && withCode === items.length ? "fares work everywhere" : "fares work from these"],
        ["Need attention", String(attention), attention ? "tap to see them" : "all complete", attention ? () => setFilter("attention") : undefined],
      ];
    }
    const counts = items.map((x) => ({ x, n: used.get(x.id) ?? 0 })).sort((p, q) => q.n - p.n);
    const tagged = destinations.reduce((t, d) => t + (Array.isArray(d.tags) ? d.tags.length : 0), 0);
    return [
      ["Vibes", String(items.length), destinations.length ? `${(tagged / destinations.length).toFixed(1)} per destination` : "ways to find a place"],
      ["Most used", counts[0] && counts[0].n ? labelOf(kind, counts[0].x) : "None", counts[0] && counts[0].n ? `${counts[0].n} destinations` : "none used yet"],
      ["Not used", String(unusedCount), unusedCount ? "tap to see them" : "all are used", unusedCount ? () => setFilter("unused") : undefined],
    ];
  }, [kind, items, destinations, used, attention, unusedCount]);

  return (
    <div>
      {stats && (
        <div className={cn("mb-4 grid gap-2 sm:gap-3", stats.length === 3 ? "grid-cols-3" : "grid-cols-2 lg:grid-cols-4")}>
          {stats.map(([l, v, note, go]) => (
            <button key={l} type="button" onClick={go} disabled={!go} className={cn("min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 text-left sm:px-4 sm:py-3", go ? "transition-colors hover:border-primary/60" : "cursor-default")}>
              <span className="block truncate text-xs text-muted-foreground">{l}</span>
              <b className={cn("mt-0.5 block text-xl tabular-nums sm:text-2xl", l === "Need attention" && attention > 0 && "text-primary")}>{v}</b>
              <span className="block truncate text-[11px] text-muted-foreground sm:text-xs">{note}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mb-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <div className="flex items-center gap-2 sm:contents">
        <div className="relative min-w-0 flex-1 sm:min-w-[200px] sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${n.many}`} aria-label={`Search ${n.many}`} className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm outline-none focus:border-primary" />
        </div>
        <Button type="button" onClick={() => setEditing({ item: null })} aria-label={n.add} title={n.add} className="size-10 shrink-0 p-0 sm:hidden"><Plus /></Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:contents">
        {FILTERS[kind].length > 1 && (
          <div className="min-w-0 max-w-full overflow-x-auto sm:overflow-visible"><Segmented value={filter} onChange={setFilter} label="Filter"
            options={FILTERS[kind].map(([value, label]) => ({ value, label, badge: value === "attention" ? attention : value === "unused" ? unusedCount : undefined }))} /></div>
        )}
        {(
          <div className="flex min-w-0 items-center gap-2">
            <div className="min-w-0 flex-1 sm:w-44 sm:flex-none"><Dropdown label="Sort by" value={sort.key + (sort.dir === 1 ? "" : "-")} onChange={(v) => setSort(v.endsWith("-") ? { key: v.slice(0, -1), dir: -1 } : { key: v, dir: 1 })} options={kind === "destination" ? [{ v: "name", label: "Name A to Z" }, { v: "rating-", label: "Top rated" }, { v: "cost", label: "Cheapest first" }, { v: "cost-", label: "Most expensive" }, { v: "region", label: "India first" }] : kind === "origin" ? [{ v: "name", label: "Name A to Z" }, { v: "iata", label: "Airport code" }] : [{ v: "name", label: "Name A to Z" }, { v: "used-", label: "Most used" }, { v: "used", label: "Least used" }]} /></div>
            <span className="inline-flex shrink-0 rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Layout">
              {([["cards", LayoutGrid, "Cards"], ["table", Rows3, "Table"]] as const).map(([v, Icon, l]) => (
                <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} aria-label={l} title={l} className={cn("grid size-8 place-items-center rounded-md transition-colors", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}><Icon className="size-4" /></button>
              ))}
            </span>
          </div>
        )}
        </div>
        <Button type="button" onClick={() => setEditing({ item: null })} className="hidden sm:ml-auto sm:inline-flex"><Plus /> {n.add}</Button>
      </div>

      {kind === "destination" && !approval && <div className="mb-4 empty:hidden"><FixDishes destinations={items} onUpdated={onChange} /></div>}

      <div className={cn(!cards && "overflow-hidden rounded-xl border border-line bg-surface")}>
        {!rows.length ? (
          <EmptyState icon={n.icon} title={items.length ? "Nothing matches" : `No ${n.many} yet`} text={items.length ? "Try a different search or filter." : `Add your first ${n.one} to get started.`}
            action={!items.length ? <Button type="button" onClick={() => setEditing({ item: null })}><Plus /> {n.add}</Button> : undefined} />
        ) : cards && kind === "origin" ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((x) => {
              const g = gaps(kind, x);
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => open(x)} className="group flex h-full w-full flex-col gap-3 rounded-xl border border-line bg-surface-2/30 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:border-primary focus-visible:outline-none">
                    <span className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Building2 className="size-5" /></span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-base font-semibold group-hover:text-primary">{labelOf(kind, x)}</b>
                        <span className="block truncate text-xs text-muted-foreground tabular-nums">{Number(x.lat).toFixed(2)}, {Number(x.lng).toFixed(2)}</span>
                      </span>
                      {x.iata ? <Badge tone="primary" className="shrink-0 font-mono">{String(x.iata)}</Badge> : <Badge tone="warn" className="shrink-0">No airport</Badge>}
                    </span>
                    <span className="mt-auto flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">{x.iata ? "Flight fares work from here" : "No flight fares from here"}</span>
                      {mine?.has(x.id) ? <Badge tone="primary">Waiting for approval</Badge> : g.length ? <Badge tone="warn" title={g.join(", ")}><TriangleAlert className="mr-1 size-3" />Fix</Badge> : <Badge tone="good">Complete</Badge>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : cards && kind === "vibe" ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((x) => {
              const n2 = used.get(x.id) ?? 0, top = Math.max(1, ...[...used.values()]);
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => open(x)} className="group flex h-full w-full flex-col gap-3 rounded-xl border border-line bg-surface-2/30 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:border-primary focus-visible:outline-none">
                    <span className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><VibeIcon id={x.id} className="size-5" /></span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-base font-semibold group-hover:text-primary">{labelOf(kind, x)}</b>
                        <span className="block truncate text-xs text-muted-foreground">{x.id}</span>
                      </span>
                      {mine?.has(x.id) ? <Badge tone="primary" className="shrink-0">Waiting</Badge> : n2 === 0 ? <Badge tone="warn" className="shrink-0">Not used</Badge> : null}
                    </span>
                    {n2 > 0 && <span className="flex flex-wrap gap-1.5">{(usedBy.get(x.id) ?? []).slice(0, 3).map((d) => <span key={d} className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">{d}</span>)}{n2 > 3 && <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">+{n2 - 3} more</span>}</span>}
                    <span className="mt-auto block">
                      <span className="mb-1 flex items-center justify-between text-xs text-muted-foreground"><span>Used by</span><b className="text-foreground tabular-nums">{n2} destination{n2 === 1 ? "" : "s"}</b></span>
                      <span aria-hidden className="block h-1.5 rounded-full bg-surface-2"><span className="block h-full rounded-full bg-primary" style={{ width: `${(n2 / top) * 100}%` }} /></span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : cards ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((x) => {
              const g = gaps(kind, x);
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => open(x)} className="group flex h-full w-full flex-col gap-3 rounded-xl border border-line bg-surface-2/30 p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:border-primary focus-visible:outline-none">
                    <span className="flex items-start gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10"><DestIcon d={x as unknown as Destination} className="size-5" /></span>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-base font-semibold group-hover:text-primary">{labelOf(kind, x)}</b>
                        <span className="block truncate text-xs text-muted-foreground">{regionOf(x)}</span>
                      </span>
                      <Badge tone={x.intl ? "primary" : "muted"} className="shrink-0">{x.intl ? "Abroad" : "India"}</Badge>
                    </span>
                    <span className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line bg-surface">
                      <span className="px-3 py-2"><span className="block text-[11px] text-muted-foreground">Rating</span><span className="mt-0.5 inline-flex items-center gap-1 font-bold tabular-nums"><Star aria-hidden className="size-3.5 fill-current text-warn" />{Number(x.rating ?? 0).toFixed(1)}</span></span>
                      <span className="px-3 py-2"><span className="block text-[11px] text-muted-foreground">Per day</span><span className="mt-0.5 block font-bold tabular-nums">₹{perDay(x).toLocaleString("en-IN")}</span></span>
                      <span className="px-3 py-2"><span className="block text-[11px] text-muted-foreground">Vibes</span><span className="mt-0.5 block font-bold tabular-nums">{Array.isArray(x.tags) ? x.tags.length : 0}</span></span>
                    </span>
                    <span className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
                      <span className="min-w-0">
                        <span className="mb-1 block text-[11px] text-muted-foreground">Best months <span className="text-good">green</span> · avoid <span className="text-bad">red</span></span>
                        <MonthStrip best={x.best} avoid={x.avoid} />
                      </span>
                      {mine?.has(x.id) ? <Badge tone="primary">Waiting for approval</Badge> : g.length ? <Badge tone="warn" className="max-w-[55%] truncate" title={g.join(", ")}><TriangleAlert className="mr-1 size-3" />{g[0]}{g.length > 1 ? ` +${g.length - 1}` : ""}</Badge> : <Badge tone="good">Complete</Badge>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line bg-surface-2/50 text-[11px] text-muted-foreground">
                <tr>
                  {th("name", kind === "vibe" ? "Vibe" : kind === "origin" ? "City" : "Destination")}
                  {kind === "destination" && <>{th("region", "Region")}{th("rating", "Rating")}{th("cost", "Per day")}<th className="px-3 py-2.5 font-semibold uppercase">Best months</th></>}
                  {kind === "origin" && th("iata", "Airport")}
                  {kind === "vibe" && th("used", "Used by")}
                  <th className="px-3 py-2.5 font-semibold uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((x) => {
                  const g = gaps(kind, x);
                  return (
                    <tr key={x.id} tabIndex={0} onClick={() => open(x)} onKeyDown={(e) => { if (e.key === "Enter") open(x); }}
                      className="cursor-pointer transition-colors hover:bg-surface-2/60 focus-visible:bg-surface-2/60 focus-visible:outline-none">
                      <td className="px-3 py-3"><b className="block font-medium">{labelOf(kind, x)}</b>{kind === "destination" && <span className="text-xs text-muted-foreground">{regionOf(x)}</span>}</td>
                      {kind === "destination" && <>
                        <td className="px-3 py-3"><Badge tone={x.intl ? "primary" : "muted"}>{x.intl ? "Abroad" : "India"}</Badge></td>
                        <td className="px-3 py-3 tabular-nums">{Number(x.rating ?? 0).toFixed(1)}</td>
                        <td className="px-3 py-3 tabular-nums">₹{perDay(x).toLocaleString("en-IN")}</td>
                        <td className="px-3 py-3"><MonthStrip best={x.best} avoid={x.avoid} /></td>
                      </>}
                      {kind === "origin" && <td className="px-3 py-3 tabular-nums">{String(x.iata ?? "") || <span className="text-muted-foreground">None</span>}</td>}
                      {kind === "vibe" && <td className="px-3 py-3 tabular-nums">{used.get(x.id) ?? 0} destination{(used.get(x.id) ?? 0) === 1 ? "" : "s"}</td>}
                      <td className="px-3 py-3">{mine?.has(x.id) ? <Badge tone="primary">Waiting for approval</Badge> : g.length ? <Badge tone="warn" className="max-w-[180px] truncate" >{g[0]}{g.length > 1 ? ` +${g.length - 1}` : ""}</Badge> : <Badge tone="good">Complete</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {/* on a phone, each row becomes a card */}
          <ul className="divide-y divide-line md:hidden">
            {shown.map((x) => {
              const g = gaps(kind, x);
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => open(x)} className="flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors active:bg-surface-2/60">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <b className="block truncate font-medium">{labelOf(kind, x)}</b>
                        {kind === "destination" && <span className="block truncate text-xs text-muted-foreground">{regionOf(x)}</span>}
                        {kind === "origin" && <span className="block text-xs text-muted-foreground">{String(x.iata ?? "") ? `Airport ${x.iata}` : "No airport code"}</span>}
                        {kind === "vibe" && <span className="block text-xs text-muted-foreground">Used by {used.get(x.id) ?? 0} destination{(used.get(x.id) ?? 0) === 1 ? "" : "s"}</span>}
                      </span>
                      {mine?.has(x.id) ? <Badge tone="primary" className="shrink-0">Waiting</Badge> : g.length ? <Badge tone="warn" className="max-w-[45%] shrink-0 truncate">{g[0]}{g.length > 1 ? ` +${g.length - 1}` : ""}</Badge> : <Badge tone="good" className="shrink-0">Complete</Badge>}
                    </span>
                    {kind === "destination" && (
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                        <Badge tone={x.intl ? "primary" : "muted"}>{x.intl ? "Abroad" : "India"}</Badge>
                        <span className="inline-flex items-center gap-1 tabular-nums"><Star aria-hidden className="size-3.5 fill-current text-warn" /> {Number(x.rating ?? 0).toFixed(1)}</span>
                        <span className="tabular-nums">₹{perDay(x).toLocaleString("en-IN")} a day</span>
                        <MonthStrip best={x.best} avoid={x.avoid} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          </>
        )}
        <nav aria-label="Pages" className={cn("flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs text-muted-foreground", cards ? "mt-2" : "border-t border-line")}>
          <span className="tabular-nums">{rows.length ? `Showing ${(cur - 1) * size + 1}–${Math.min(cur * size, rows.length)} of ${rows.length}` : "Nothing to show"}{rows.length !== items.length ? ` (${items.length} ${n.many} in all)` : ""}</span>
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1.5">Per page
              <span className="w-[4.5rem]"><Dropdown label="Per page" value={String(size)} onChange={(v) => setSize(Number(v))} options={[12, 24, 48, 100].map((v) => ({ v: String(v), label: String(v) }))} /></span>
            </span>
            <Button type="button" variant="outline" size="sm" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Previous page"><ChevronLeft /></Button>
            <span className="min-w-16 text-center tabular-nums">Page {cur} of {last}</span>
            <Button type="button" variant="outline" size="sm" disabled={cur >= last} onClick={() => setPage(cur + 1)} aria-label="Next page"><ChevronRight /></Button>
          </span>
        </nav>
      </div>

      <Sheet open={!!editing} onOpenChange={(o) => { if (!o) requestClose(); }}>
        <SheetContent className="w-full gap-0 border-line sm:max-w-3xl" showCloseButton>
          <div className="border-b border-line px-6 py-4 pr-14">
            <SheetTitle className="text-lg">{editing?.item ? `Edit ${n.one}` : n.add}</SheetTitle>
            <SheetDescription>{approval ? "Make your changes and send them. They show in the app once an admin approves them." : editing?.item ? "Change anything, then save. The site updates within a few minutes." : "Fill in the details and add it. Required fields are marked."}</SheetDescription>
          </div>
          {editing && (
            <ItemEditor key={editing.item?.id ?? "new"} kind={kind} item={editing.item} prefill={editing.prefill} vibeIds={vibeIds} taken={items.map((x) => x.id)} onSaved={saved} approval={approval} onSubmitted={submitted} onDeleted={deleted} onClose={close} registerDirty={setDirty} requestClose={requestClose} />
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDialog open={askDiscard} danger={false} confirmLabel="Discard changes" title="Discard your changes?" text="You have changes that are not saved. If you close now they are lost." onConfirm={close} onCancel={() => setAskDiscard(false)} />
    </div>
  );
}