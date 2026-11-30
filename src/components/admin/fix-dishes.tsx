"use client";

import { Loader2, Wand2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dishCoverage, fillMissingDishes } from "@/lib/dishes";
import type { Item } from "./fields";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Goes through the destinations that lack a veg, a non-veg or a sweet, snack or drink dish, asks the AI for dishes,
 * adds only the missing kinds, and saves each one. Runs when the admin presses the button, one place at a time.
 */
export function FixDishes({ destinations, onUpdated }: { destinations: Item[]; onUpdated: (items: Item[]) => void }) {
  const todo = destinations.filter((d) => !dishCoverage((d.eat as string[]) ?? []).ok);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  if (!todo.length && !busy) return null;

  const run = async () => {
    setBusy(true);
    let fixed = 0, skipped = 0, current = destinations;
    try {
      for (let i = 0; i < todo.length; i++) {
        const d = todo[i];
        setProgress(`Fixing ${i + 1} of ${todo.length}: ${String(d.name)}…`);
        let res: Response | null = null;
        for (let attempt = 0; attempt < 2; attempt++) { // one retry if the AI is busy
          res = await fetch("/api/admin/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: String(d.name), state: String(d.state ?? "") || undefined, country: String(d.country ?? "") || undefined, intl: d.intl === true, lat: Number(d.lat), lng: Number(d.lng) }) });
          if (res.status !== 502) break;
          await pause(4000);
        }
        const j = (await res!.json().catch(() => ({}))) as { fill?: { eat?: string[] }; error?: string };
        if (!res!.ok || !j.fill) { toast(j.error || "The AI did not answer. Stopped."); break; }
        const add = fillMissingDishes((d.eat as string[]) ?? [], j.fill.eat ?? []);
        if (!add.length) { skipped++; continue; }
        const next = { ...d, eat: [...((d.eat as string[]) ?? []), ...add] };
        const put = await fetch("/api/admin/destinations?kind=destination", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
        const pj = (await put.json().catch(() => ({}))) as { error?: string };
        if (!put.ok) { toast(`${String(d.name)} could not be saved: ${pj.error ?? put.status}`); skipped++; continue; }
        fixed++;
        current = current.map((x) => (x.id === d.id ? next : x));
        onUpdated(current);
        await pause(600); // be gentle with the AI's rate limit
      }
    } finally {
      setBusy(false);
      setProgress("");
      toast(`Added missing dishes to ${fixed} place${fixed === 1 ? "" : "s"}${skipped ? `. ${skipped} still need${skipped === 1 ? "s" : ""} a manual look.` : "."}`);
    }
  };

  return (
    <div className="rounded-xl border border-warn/40 bg-warn/10 p-3">
      <p className="text-xs text-muted-foreground"><b className="text-foreground">{todo.length}</b> destination{todo.length === 1 ? " is" : "s are"} missing a veg, non-veg or sweet, snack or drink dish, which is now required to save. The AI can add just the missing ones, and you can review them afterwards.</p>
      <Button type="button" size="sm" className="mt-2 h-auto min-h-8 py-1.5 text-left whitespace-normal" onClick={run} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Wand2 />} {busy ? progress : `Add the missing dishes with AI`}</Button>
    </div>
  );
}