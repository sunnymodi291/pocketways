"use client";

import Link from "next/link";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Destination } from "@/lib/types";
import { cn } from "@/lib/utils";

const TEMPLATE: Destination = {
  id: "new-place", name: "New place", state: "State", emoji: "📍", lat: 20, lng: 78, tags: ["beach"], for: ["friends", "couple"],
  clim: "plain", best: [11, 12, 1, 2], avoid: [6, 7], stay: 1500, food: 600, local: 1200, act: 500, rail: 10, air: 30, rating: 4.2,
  desc: "One or two sentences that sell the place.", hl: ["First sight to see"], eat: ["A dish to try"], tips: ["A useful tip"], skip: ["Something to skip"], near: "Nearby town",
};

/** A simple editor for the destination list: pick one, edit its JSON, save. Checked on the server before it is stored. */
export function AdminDestinations({ initial }: { initial: Destination[] }) {
  const [list, setList] = useState(initial);
  const [id, setId] = useState<string | null>(initial[0]?.id ?? null);
  const current = useMemo(() => list.find((d) => d.id === id) ?? null, [list, id]);
  const [text, setText] = useState(() => JSON.stringify(initial[0] ?? TEMPLATE, null, 2));
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");

  const open = (d: Destination) => { setId(d.id); setText(JSON.stringify(d, null, 2)); };
  const add = () => { setId(null); setText(JSON.stringify(TEMPLATE, null, 2)); };

  const save = async () => {
    let body: unknown;
    try { body = JSON.parse(text); } catch { return toast("That is not valid JSON. Check commas and quotes"); }
    setBusy(true);
    try {
      const r = await fetch("/api/admin/destinations", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; saved?: string };
      if (!r.ok) return void toast(j.error || "Couldn't save");
      const d = body as Destination;
      setList((l) => (l.some((x) => x.id === d.id) ? l.map((x) => (x.id === d.id ? d : x)) : [...l, d]));
      setId(d.id);
      toast(`Saved ${d.name}. The site updates within a few minutes.`);
    } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!current || !confirm(`Delete ${current.name}? This removes it from the planner and guides.`)) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/destinations?id=${current.id}`, { method: "DELETE" });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't delete");
      const rest = list.filter((x) => x.id !== current.id);
      setList(rest);
      if (rest[0]) open(rest[0]); else add();
      toast("Deleted");
    } finally { setBusy(false); }
  };

  const shown = list.filter((d) => !filter || `${d.name} ${d.state}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Edit destinations</h1>
          <p className="text-sm text-muted-foreground">{list.length} destinations. Changes are checked, saved to the database and shown on the site within a few minutes.</p>
        </div>
        <Link href="/" className="text-sm font-medium text-primary hover:underline">Back to the planner</Link>
      </div>
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <aside className="rounded-xl border border-line bg-surface">
          <div className="flex items-center gap-2 border-b border-line p-2">
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search" aria-label="Search destinations"
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-2.5 text-sm outline-none focus:border-primary" />
            <Button type="button" size="sm" variant="outline" onClick={add} aria-label="New destination"><Plus /></Button>
          </div>
          <ul className="max-h-[70vh] overflow-y-auto p-1">
            {shown.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => open(d)}
                  className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-surface-2", d.id === id && "bg-surface-2 font-medium text-primary")}>
                  <span aria-hidden>{d.emoji}</span>
                  <span className="min-w-0 flex-1 truncate">{d.name}</span>
                  <span className="text-xs text-muted-foreground">{d.state}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <section className="rounded-xl border border-line bg-surface p-3">
          <label htmlFor="dest-json" className="mb-2 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {current ? `Editing ${current.name}` : "New destination"} (JSON)
          </label>
          <textarea id="dest-json" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
            className="h-[60vh] w-full resize-y rounded-lg border border-line bg-surface-2 p-3 font-mono text-xs leading-relaxed outline-none focus:border-primary" />
          <p className="mt-2 text-xs text-muted-foreground">
            Costs are in INR for the budget stay style: <code>stay</code> is a room per night, <code>food</code> and <code>act</code> are per person per day, <code>local</code> is per vehicle per day.
            Months are numbers 1 to 12. Changing <code>id</code> creates a new destination.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" onClick={save} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
            {current && <Button type="button" variant="outline" onClick={remove} disabled={busy} className="text-bad"><Trash2 /> Delete</Button>}
          </div>
        </section>
      </div>
    </main>
  );
}