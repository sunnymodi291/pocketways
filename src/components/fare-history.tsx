"use client";

import { TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { TrendChart } from "@/components/charts";
import { cn } from "@/lib/utils";

interface Point { day: string; price: number }
const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * How the cheapest fare for this route and month has moved, so people can tell if now is a good price.
 * `fareKey` is the same key the fare lookup uses (FROM-TO-YYYY-MM). Says so plainly until a second day has been recorded.
 */
export function FareHistory({ fareKey, price, alertAt }: { fareKey: string; price?: number; /** the price a person set an alert for, shown as a note */ alertAt?: number }) {
  const [pts, setPts] = useState<Point[] | null>(null);
  const [from, to, key] = [fareKey.slice(0, 3), fareKey.slice(4, 7), fareKey.slice(8)];
  useEffect(() => {
    let live = true;
    setPts(null);
    fetch(`/api/fare/history?from=${from}&to=${to}&month=${key}`)
      .then((r) => (r.ok ? r.json() : { points: [] }))
      .then((j) => live && setPts(j.points ?? []))
      .catch(() => live && setPts([]));
    return () => { live = false; };
  }, [from, to, key]);

  if (!pts) return null;
  if (pts.length < 2) {
    return <p className="mb-2.5 rounded-xl border border-dashed border-line p-3 text-[12px] text-muted-foreground">Price history starts building from today. Check back in a few days to see if the fare is going up or down.</p>;
  }
  const prices = pts.map((p) => p.price);
  const sorted = [...prices].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const low = sorted[0];
  const high = sorted[sorted.length - 1];
  const diff = price === undefined ? 0 : (price - median) / median;
  const verdict = price === undefined || pts.length < 4 ? null : diff <= -0.05 ? "cheap" : diff >= 0.05 ? "dear" : "usual";
  return (
    <div className="mb-2.5 rounded-xl border border-line bg-surface-2/40 p-3">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <b className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Price history</b>
        {verdict && (
          <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", verdict === "cheap" ? "text-good" : verdict === "dear" ? "text-bad" : "text-muted-foreground")}>
            {verdict === "cheap" ? <TrendingDown className="size-3.5" /> : verdict === "dear" ? <TrendingUp className="size-3.5" /> : null}
            {verdict === "cheap" ? `${Math.round(-diff * 100)}% below the usual fare` : verdict === "dear" ? `${Math.round(diff * 100)}% above the usual fare` : "About the usual fare"}
          </span>
        )}
      </div>
      <TrendChart tone={verdict === "cheap" ? "text-good" : "text-primary"} unit="₹ return" height={96} data={pts.map((p) => ({ label: short(p.day), n: p.price }))} />
      <p className="mt-1 text-[11px] text-muted-foreground">Lowest seen {inr(low)} · highest {inr(high)} · over {pts.length} days we checked.{alertAt ? ` Your alert is at ${inr(alertAt)}${low <= alertAt ? ", and the fare has been under it" : ", and the fare has not reached it yet"}.` : ""} Fares change often, so treat this as a guide.</p>
    </div>
  );
}
