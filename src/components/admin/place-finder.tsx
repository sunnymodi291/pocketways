"use client";

import { Loader2, MapPin, Search } from "lucide-react";
import { useEffect, useState } from "react";
import type { PlaceCandidate } from "@/lib/place-suggest";

/** Type a place name, pick the right one, and the form fills in what it can from the location. */
export function PlaceFinder({ what, onPick, onSkip, busy, initialQuery = "" }: { what: string; onPick: (p: PlaceCandidate) => void; onSkip: () => void; busy: boolean; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [list, setList] = useState<PlaceCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setList(null); setErr(""); return; }
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/admin/place?q=${encodeURIComponent(term)}`)
        .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Search failed"); return j.places as PlaceCandidate[]; })
        .then((p) => { setList(p); setErr(""); })
        .catch((e: Error) => { setList(null); setErr(e.message); })
        .finally(() => setLoading(false));
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="mx-auto max-w-xl py-6">
      <h3 className="text-lg font-semibold">Where is the {what}?</h3>
      <p className="mt-1 text-sm text-muted-foreground">Search for it and we will fill in the location, region, best months and starting costs for you. You can change everything afterwards.</p>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search a ${what}, for example Hampi or Bali`} aria-label={`Search for a ${what}`}
          className="h-11 w-full rounded-xl border border-line bg-surface-2 pr-10 pl-9 text-sm outline-none focus:border-primary" />
        {(loading || busy) && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
      {list && !list.length && <p className="mt-3 text-sm text-muted-foreground">No place found. Try another spelling, or enter the details yourself.</p>}
      {list && list.length > 0 && (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {list.map((p, i) => (
            <li key={i}>
              <button type="button" disabled={busy} onClick={() => onPick(p)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-2 disabled:opacity-60">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><MapPin className="size-4" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-medium">{p.name}</b>
                  <span className="block truncate text-xs text-muted-foreground">{[p.admin1, p.country].filter(Boolean).join(", ")}{p.elevation != null ? ` · ${Math.round(p.elevation)} m` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onSkip} className="mt-5 text-sm font-medium text-primary hover:underline">Enter the details myself</button>
    </div>
  );
}