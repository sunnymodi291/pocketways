"use client";

import Link from "next/link";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Catalog } from "@/lib/catalog-store";
import { cn } from "@/lib/utils";

type Kind = "destination" | "origin" | "vibe";
type Item = { id: string } & Record<string, unknown>;

const TABS: { kind: Kind; label: string; one: string; key: keyof Catalog }[] = [
  { kind: "destination", label: "Destinations", one: "destination", key: "destinations" },
  { kind: "origin", label: "Home cities", one: "city", key: "origins" },
  { kind: "vibe", label: "Vibes", one: "vibe", key: "vibes" },
];

const TEMPLATE: Record<Kind, Item> = {
  destination: {
    id: "new-place", name: "New place", state: "State", emoji: "📍", lat: 20, lng: 78, tags: ["beach"], for: ["friends", "couple"],
    clim: "plain", best: [11, 12, 1, 2], avoid: [6, 7], stay: 1500, food: 600, local: 1200, act: 500, rail: 10, air: 30, iata: "GOI", rating: 4.2,
    desc: "One or two sentences that sell the place.", hl: ["First sight to see"], eat: ["A dish to try"], tips: ["A useful tip"], skip: ["Something to skip"], near: "Nearby town",
  },
  origin: { id: "new-city", name: "New city", lat: 20, lng: 78, iata: "DEL" },
  vibe: { id: "new-vibe", label: "New vibe", icon: "✨" },
};
const HELP: Record<Kind, string> = {
  destination: "Costs are in INR for the budget stay style: stay is a room per night, food and act are per person per day, local is per vehicle per day. Months are numbers 1 to 12. iata is the nearest airport code. Changing id creates a new destination.",
  origin: "A city people can start from. iata is its airport code, used for flight fares. Changing id creates a new city.",
  vibe: "A filter chip. Destinations are matched through their tags, so a vibe id should match a tag used in destinations.",
};
const labelOf = (kind: Kind, x: Item) => String(kind === "vibe" ? x.label : x.name);

/** A simple editor for the content that lives in the database: pick an item, edit its JSON, save. Checked on the server before it is stored. */
export function AdminDestinations({ initial }: { initial: Catalog }) {
  const [data, setData] = useState<Catalog>(initial);
  const [kind, setKind] = useState<Kind>("destination");
  const tab = TABS.find((t) => t.kind === kind)!;
  const list = data[tab.key] as unknown as Item[];
  const [id, setId] = useState<string | null>(list[0]?.id ?? null);
  const current = list.find((d) => d.id === id) ?? null;
  const [text, setText] = useState(() => JSON.stringify(list[0] ?? TEMPLATE.destination, null, 2));
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");

  const open = (d: Item) => { setId(d.id); setText(JSON.stringify(d, null, 2)); };
  const add = (k: Kind = kind) => { setId(null); setText(JSON.stringify(TEMPLATE[k], null, 2)); };
  const switchTab = (k: Kind) => {
    setKind(k);
    setFilter("");
    const first = (data[TABS.find((t) => t.kind === k)!.key] as unknown as Item[])[0];
    if (first) { setId(first.id); setText(JSON.stringify(first, null, 2)); } else add(k);
  };
  const put = (next: Catalog) => setData(next);

  const save = async () => {
    let body: Item;
    try { body = JSON.parse(text); } catch { return toast("That is not valid JSON. Check commas and quotes"); }
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/destinations?kind=${kind}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't save");
      const has = list.some((x) => x.id === body.id);
      put({ ...data, [tab.key]: has ? list.map((x) => (x.id === body.id ? body : x)) : [...list, body] });
      setId(body.id);
      toast(`Saved ${labelOf(kind, body)}. The site updates within a few minutes.`);
    } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!current || !confirm(`Delete ${labelOf(kind, current)}? This removes it from the site.`)) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/destinations?kind=${kind}&id=${current.id}`, { method: "DELETE" });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't delete");
      const rest = list.filter((x) => x.id !== current.id);
      put({ ...data, [tab.key]: rest });
      if (rest[0]) open(rest[0]); else add();
      toast("Deleted");
    } finally { setBusy(false); }
  };

  const shown = list.filter((d) => !filter || `${labelOf(kind, d)} ${d.state ?? ""}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Edit content</h1>
          <p className="text-sm text-muted-foreground">Everything the app shows comes from the database. Changes are checked, saved and live on the site within a few minutes.</p>
        </div>
        <Link href="/" className="text-sm font-medium text-primary hover:underline">Back to the planner</Link>
      </div>
      <div role="tablist" className="mb-4 flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <button key={t.kind} type="button" role="tab" aria-selected={t.kind === kind} onClick={() => switchTab(t.kind)}
            className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors", t.kind === kind ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label} <span className="text-xs opacity-70">{(data[t.key] as unknown[]).length}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <aside className="rounded-xl border border-line bg-surface">
          <div className="flex items-center gap-2 border-b border-line p-2">
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search" aria-label={`Search ${tab.label.toLowerCase()}`}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2.5 text-sm outline-none focus:border-primary" />
            <Button type="button" size="sm" variant="outline" onClick={() => add()} aria-label={`New ${tab.one}`}><Plus /></Button>
          </div>
          <ul className="max-h-[70vh] overflow-y-auto p-1">
            {shown.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => open(d)}
                  className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface-2", d.id === id && "bg-surface-2 font-medium text-primary")}>
                  <span aria-hidden>{String(d.emoji ?? d.icon ?? "")}</span>
                  <span className="min-w-0 flex-1 truncate">{labelOf(kind, d)}</span>
                  <span className="text-xs text-muted-foreground">{String(d.state ?? d.iata ?? "")}</span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="p-3 text-sm text-muted-foreground">Nothing here yet. Use + to add a {tab.one}.</li>}
          </ul>
        </aside>
        <section className="rounded-xl border border-line bg-surface p-3">
          <label htmlFor="item-json" className="mb-2 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {current ? `Editing ${labelOf(kind, current)}` : `New ${tab.one}`} (JSON)
          </label>
          <textarea id="item-json" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
            className="h-[60vh] w-full resize-y rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed outline-none focus:border-primary" />
          <p className="mt-2 text-xs text-muted-foreground">{HELP[kind]}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
            {current && <Button type="button" variant="outline" onClick={remove} disabled={busy} className="text-bad"><Trash2 /> Delete</Button>}
          </div>
        </section>
      </div>
    </main>
  );
}