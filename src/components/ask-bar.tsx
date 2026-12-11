"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cleanFilters, describe, parseQuery, type Ctx, type Filters } from "@/lib/assist";
import { ORIGINS, VIBES } from "@/lib/catalog-store";
import { useTrip } from "@/lib/store";
import { cn } from "@/lib/utils";

const EXAMPLES = ["4 days, ₹25k, October, beaches", "weekend from Mumbai under 12 hours by train", "family of 4, 1 lakh, December, hills"];

/**
 * Write the trip in plain words and the planner fills itself in. Understood on the device first (instant, free);
 * only a sentence the rules could not read is sent to the server, which may ask an AI, and a failure there never blocks anything.
 */
function useAsk(onFind: () => void) {
  const set = useTrip((s) => s.set);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (text: string) => {
    const t = text.trim();
    if (t.length < 3 || busy) return;
    const ctx: Ctx = { origins: ORIGINS.map((o) => ({ id: o.id, name: o.name })), vibes: VIBES.map((v) => ({ id: v.id, label: v.label })) };
    let f: Filters = parseQuery(t, ctx);
    if (Object.keys(f).length < 3) { // few words recognised: let the server try, within the free allowance
      setBusy(true);
      try {
        const r = await fetch("/api/assist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: t }) });
        if (r.status === 429) toast("You asked a lot just now. Try again in a little while");
        else if (r.ok) f = { ...f, ...cleanFilters(((await r.json()) as { filters?: unknown }).filters, ctx) };
      } catch { /* the plain reading still stands */ } finally { setBusy(false); }
    }
    const said = describe(f, ctx);
    if (!said.length) return void toast("Couldn't pick anything out. Try: 4 days, ₹25k, October, beaches");
    set(f);
    toast(`Searching: ${said.join(" · ")}`);
    setQ("");
    onFind();
  };
  return { q, setQ, busy, run };
}

/** A slim bar for the top of the page: one line, no examples. */
export function AskBarInline({ onFind, className, autoFocus }: { onFind: () => void; className?: string; autoFocus?: boolean }) {
  const { q, setQ, busy, run } = useAsk(onFind);
  return (
    <form onSubmit={(e) => { e.preventDefault(); void run(q); }} role="search" className={cn("flex h-9 min-w-0 items-center gap-2 rounded-lg bg-surface-2/70 pr-1 pl-3 transition-colors focus-within:bg-surface-2 hover:bg-surface-2", className)}>
      {busy ? <Loader2 className="tw-spin size-4 shrink-0 text-primary" /> : <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />}
      <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} autoFocus={autoFocus} aria-label="Describe your trip in a few words"
        placeholder="Say it: 4 days, ₹25k, October, beaches" className="min-w-0 flex-1 bg-transparent text-[13px] font-medium outline-none placeholder:font-normal placeholder:text-muted-foreground" />
      <button type="submit" disabled={busy || q.trim().length < 3} className="h-7 shrink-0 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground transition-opacity disabled:pointer-events-none disabled:opacity-40">Ask</button>
    </form>
  );
}

/** The roomier version with example sentences, for the small-screen panel. */
export function AskBarPanel({ onFind }: { onFind: () => void }) {
  const { q, setQ, busy, run } = useAsk(onFind);
  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); void run(q); }} className="flex items-center gap-1 rounded-2xl bg-surface-2 p-1.5">
        <Sparkles className="ml-3 size-4 shrink-0 text-primary" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} autoFocus aria-label="Describe your trip in a few words"
          placeholder="Say it: 4 days, ₹25k, October, beaches" className="h-10 min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none placeholder:text-muted-foreground" />
        <button type="submit" disabled={busy || q.trim().length < 3} className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:pointer-events-none disabled:opacity-50">
          {busy ? <Loader2 className="tw-spin size-4" /> : null} Ask
        </button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {EXAMPLES.map((x) => (
          <button key={x} type="button" onClick={() => { setQ(x); void run(x); }} className="rounded-full border border-line px-2.5 py-1 text-[12px] text-muted-foreground transition-colors hover:border-primary hover:text-primary">{x}</button>
        ))}
      </div>
    </div>
  );
}
