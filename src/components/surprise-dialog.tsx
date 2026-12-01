"use client";

import { Clock, Dices, Minus, Plus, Shuffle, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { VIBES } from "@/lib/catalog-store";
import { computeResults, fmt, hrsLabel, MONTHS } from "@/lib/engine";
import { useTrip } from "@/lib/store";
import { SURPRISE_BUDGETS, SURPRISE_DAYS, pickSurprises } from "@/lib/surprise";
import { useSurprise } from "@/lib/use-surprise";
import { cn } from "@/lib/utils";

const chip = (on: boolean) => cn("h-8 shrink-0 rounded-full border px-3 text-xs font-medium whitespace-nowrap transition-colors", on ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary hover:text-foreground");

/**
 * "Surprise me": pick a budget, the number of days and a mood, and get three trips that fit. Shuffle draws another three.
 * Choosing one fills those answers into the planner and opens the trip.
 */
export function SurpriseDialog({ onOpen }: { onOpen: (id: string) => void }) {
  const { open, hide } = useSurprise();
  const S = useTrip((s) => s.S);
  const set = useTrip((s) => s.set);
  const [budget, setBudget] = useState<number>(() => SURPRISE_BUDGETS.reduce((a, b) => (Math.abs(b - S.budget) < Math.abs(a - S.budget) ? b : a)));
  const [days, setDays] = useState(Math.min(Math.max(S.days, SURPRISE_DAYS.min), SURPRISE_DAYS.max));
  const [mood, setMood] = useState<string>("");
  const [draw, setDraw] = useState(0);

  const fits = useMemo(
    () => computeResults({ ...S, budget, budgetMode: "pp", days, vibes: mood ? [mood] : [], stretch: false, hideOff: true, sort: "match" }).results,
    [S, budget, days, mood],
  );
  // a new draw when the filters change or Shuffle is pressed
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const picks = useMemo(() => pickSurprises(fits, 3), [fits, draw]);

  const go = (id: string) => {
    set({ budget, budgetMode: "pp", days, vibes: mood ? [mood] : [] });
    hide();
    onOpen(id);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && hide()}>
      <DialogContent className="max-h-[92dvh] gap-4 overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Dices className="size-5 text-primary" /> Surprise me</DialogTitle>
          <DialogDescription>Tell us the budget, the days and the mood. We pick three trips from {MONTHS[S.month - 1]} that fit.</DialogDescription>
        </DialogHeader>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Budget per person</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Budget per person">
            {SURPRISE_BUDGETS.map((b) => <button key={b} type="button" role="radio" aria-checked={b === budget} onClick={() => setBudget(b)} className={chip(b === budget)}>{fmt(b)}</button>)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Days</span>
            <div className="inline-flex items-center gap-2 rounded-lg border border-line p-1">
              <button type="button" aria-label="Fewer days" disabled={days <= SURPRISE_DAYS.min} onClick={() => setDays((d) => d - 1)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:text-primary disabled:opacity-40"><Minus className="size-4" /></button>
              <b className="w-12 text-center text-sm tabular-nums" aria-live="polite">{days} days</b>
              <button type="button" aria-label="More days" disabled={days >= SURPRISE_DAYS.max} onClick={() => setDays((d) => d + 1)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:text-primary disabled:opacity-40"><Plus className="size-4" /></button>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">Mood</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Mood">
              <button type="button" role="radio" aria-checked={mood === ""} onClick={() => setMood("")} className={chip(mood === "")}>Anything</button>
              {VIBES.map((v) => <button key={v.id} type="button" role="radio" aria-checked={mood === v.id} onClick={() => setMood(v.id)} className={chip(mood === v.id)}>{v.label}</button>)}
            </div>
          </div>
        </div>

        <div className="border-t border-line pt-4">
          {picks.length === 0 ? (
            <p className="rounded-xl bg-surface-2/60 p-4 text-sm text-muted-foreground">Nothing fits that yet. Try a bigger budget, more days or another mood.</p>
          ) : (
            <ul className="space-y-2">
              {picks.map((r) => (
                <li key={r.d.id}>
                  <button type="button" onClick={() => go(r.d.id)} className="flex w-full items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-primary">
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-sm">{r.d.name}</b>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Star className="size-3 fill-current text-warn" /> {r.d.rating}</span>
                        {r.mode && <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {r.mode.name}, {hrsLabel(r.mode.hrs)}</span>}
                        <span>{r.score}% match</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right"><b className="block text-sm tabular-nums">{fmt(r.cost.total)}</b><span className="text-[11px] text-muted-foreground">per person</span></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => setDraw((n) => n + 1)} disabled={fits.length <= 3}><Shuffle /> Show me others</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
