"use client";

import { TrendingDown } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { trackStep } from "@/lib/track";
import { ORIGINS } from "@/lib/catalog-store";
import { destOf } from "@/lib/engine";
import { useTrip } from "@/lib/store";
import { Dropdown } from "./kit";

interface State { on: boolean; from: string | null; places: string[] }

/** Opt in to price-drop tips: an email when a place you saved is clearly cheaper than usual. Off until the person turns it on. */
export function FareTipsCard() {
  const home = useTrip((s) => s.S.from);
  const [s, setS] = useState<State | null>(null);
  const [from, setFrom] = useState(home);
  useEffect(() => {
    fetch("/api/me/fare-tips", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j: State | null) => { if (j) { setS(j); if (j.from) setFrom(j.from); } }).catch(() => {});
  }, []);
  const save = async (on: boolean, city = from) => {
    const before = s;
    setS((p) => (p ? { ...p, on, from: on ? city : null } : p)); // switches at once
    if (on) trackStep("tips");
    toast(on ? "Price-drop tips are on" : "Price-drop tips are off");
    const r = await fetch("/api/me/fare-tips", on ? { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: city }) } : { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setS(before); if (before?.from) setFrom(before.from); toast("Couldn't change that. Try again"); }
  };
  if (!s) return null;
  const valid = ORIGINS.some((o) => o.id === from); // a blank or unknown city must be picked first
  return (
    <div className="border-b border-line px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><TrendingDown className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <b className="block text-sm font-medium">Price-drop tips</b>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">We email you when flights to a place you saved are clearly cheaper than usual (at least 12% and ₹1,500 less). No price to set. At most one email a day, and every email has a one-click stop link.</p>
          {s.places.length > 0 ? <p className="mt-1.5 text-xs text-muted-foreground">Watching: <b className="text-foreground">{s.places.map((id) => destOf(id)?.name ?? id).join(", ")}</b></p> : <p className="mt-1.5 text-xs text-muted-foreground">Save a trip with the heart button and it is watched automatically.</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="w-52 max-w-full"><Dropdown label="Flying from" placeholder="Choose your city" value={valid ? from : ""} onChange={(v) => { setFrom(v); if (s.on) void save(true, v); }} options={ORIGINS.map((o) => ({ v: o.id, label: o.name }))} /></div>
            <button type="button" disabled={!s.on && !valid} onClick={() => save(!s.on)} className={s.on ? "h-9 rounded-lg border border-line px-4 text-sm font-medium hover:border-primary/60 hover:text-primary " : "h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"}>{s.on ? "Turn off" : "Turn on tips"}</button>
          </div>
          {s.on && <p className="mt-2 text-xs text-muted-foreground">Tips start once we have a few days of prices for your places, so the first one can take about a week.</p>}
        </div>
      </div>
    </div>
  );
}
