"use client";

import { ArrowDown, ArrowUp, Building2, MapPin, Plus, Search, Sparkles, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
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
  vibe: [["all", "All"]],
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
  const [dirty, setDirty] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);

  const used = useMemo(() => {
    const m = new Map<string, number>();
    if (kind === "vibe") for (const d of destinations) for (const t of (d.tags as string[]) ?? []) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  }, [kind, destinations]);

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
      .filter((x) => filter === "all" || (filter === "india" && !x.intl) || (filter === "abroad" && !!x.intl) || (filter === "attention" && gaps(kind, x).length > 0))
      .sort((a, b) => { const A = val(a), B = val(b); return (A < B ? -1 : A > B ? 1 : 0) * sort.dir; });
  }, [items, q, filter, sort, kind, used]);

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

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${n.many}`} aria-label={`Search ${n.many}`} className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm outline-none focus:border-primary" />
        </div>
        {FILTERS[kind].length > 1 && (
          <Segmented value={filter} onChange={setFilter} label="Filter"
            options={FILTERS[kind].map(([value, label]) => ({ value, label, badge: value === "attention" ? attention : undefined }))} />
        )}        <Button type="button" onClick={() => setEditing({ item: null })} className="ml-auto"><Plus /> {n.add}</Button>
      </div>

      {kind === "destination" && !approval && <div className="mb-4 empty:hidden"><FixDishes destinations={items} onUpdated={onChange} /></div>}

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        {!rows.length ? (
          <EmptyState icon={n.icon} title={items.length ? "Nothing matches" : `No ${n.many} yet`} text={items.length ? "Try a different search or filter." : `Add your first ${n.one} to get started.`}
            action={!items.length ? <Button type="button" onClick={() => setEditing({ item: null })}><Plus /> {n.add}</Button> : undefined} />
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
                {rows.map((x) => {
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
            {rows.map((x) => {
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
        <div className="border-t border-line px-3 py-2 text-xs text-muted-foreground">{rows.length} of {items.length} {n.many}</div>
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