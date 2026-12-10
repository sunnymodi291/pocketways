"use client";

import { trackStep } from "@/lib/track";
import { BellRing, Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { nudgePush } from "@/lib/nudge";
import { useRouter } from "next/navigation";
import { manageToast } from "@/lib/manage-toast";
import { Button } from "@/components/ui/button";
import { MONTHS, fmt } from "@/lib/engine";
import { useAccount } from "@/lib/use-account";
import { cn } from "@/lib/utils";
import { SignInButton } from "./sign-in";

const MIN = 1000;
const STEPS = [5, 10, 20] as const;
const roundTo100 = (n: number) => Math.max(MIN, Math.floor(n / 100) * 100);

interface Watch { id: string; threshold: number }

/**
 * Price alert for one route and month. The traveller picks the price: type it, or tap a quick drop (5, 10, 20%).
 * Shows an alert that is already set, so it can be changed or stopped instead of set twice.
 */
export function FareAlert({ from, destId, month, price }: { from: string; destId: string; month: number; price: number }) {
  const router = useRouter();
  const { isSignedIn } = useAccount();
  const [value, setValue] = useState(String(roundTo100(price * 0.9)));
  const [watch, setWatch] = useState<Watch | null>(null);
  const [busy, setBusy] = useState(false);

  // a new month or fare means a new suggested price (an alert that is already set keeps its own, below)
  useEffect(() => { setValue(String(roundTo100(price * 0.9))); }, [price, month, destId, from]);

  // is there already an alert for this fare?
  useEffect(() => {
    setWatch(null);
    let on = true;
    fetch("/api/me/reminders")
      .then((r) => (r.ok ? r.json() : { reminders: [] }))
      .then((d: { reminders?: { id: string; kind: string; destId: string; from: string; month: number | null; threshold: number | null }[] }) => {
        const hit = d.reminders?.find((x) => x.kind === "fare" && x.destId === destId && x.from === from && x.month === month && x.threshold);
        if (on) { setWatch(hit ? { id: hit.id, threshold: hit.threshold! } : null); if (hit?.threshold) setValue(String(hit.threshold)); }
      })
      .catch(() => {});
    return () => { on = false; };
  }, [isSignedIn, destId, from, month]);

  const n = Number(value.replace(/[^\d]/g, "")) || 0;
  const problem = n < MIN ? `Pick at least ${fmt(MIN)}.` : n >= price ? `Pick a price below today's fare (${fmt(price)}), or it would email you straight away.` : "";
  const saving = price - n;

  const save = async () => {
    if (problem) return toast(problem);
    setBusy(true);
    try {
      const r = await fetch("/api/me/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "fare", destId, from, month, threshold: n }),
      });
      const j = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!r.ok || !j.id) throw new Error(j.error || "Couldn't set the alert");
      setWatch({ id: j.id, threshold: n });
      trackStep("alert");
      nudgePush("alert");
      manageToast(`Alert set. We'll email you if ${MONTHS[month - 1]} fares fall below ${fmt(n)}.`, "reminders", router.push);
    } catch (e) {
      toast((e as Error).message || "Couldn't set the alert. Try again");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!watch) return;
    const before = watch;
    setWatch(null); // stops at once; comes back only if the server refuses
    toast("Alert stopped");
    const r = await fetch(`/api/me/reminders?id=${before.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setWatch(before); toast("Couldn't stop the alert. Try again"); }
  };

  return (
    <div className="mb-2.5 rounded-xl border border-line bg-surface p-3">
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-primary"><BellRing className="size-4" /></span>
        <div className="min-w-0">
          <b className="block text-[13px] font-semibold">Price alert</b>
          <span className="block text-[11px] leading-snug text-muted-foreground">Email me when the {MONTHS[month - 1]} return fare drops below</span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <label className={cn("flex h-9 min-w-0 flex-1 items-center gap-1 rounded-lg border bg-surface-2 px-3 text-sm transition-colors focus-within:border-primary", problem ? "border-bad/60" : "border-line")}>
          <span className="text-muted-foreground">₹</span>
          <input
            inputMode="numeric"
            aria-label="Alert me when the fare is below, in rupees"
            value={n ? n.toLocaleString("en-IN") : ""}
            onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
            className="min-w-0 flex-1 bg-transparent font-semibold tabular-nums outline-none"
            placeholder="Your price"
          />
        </label>
        {isSignedIn ? (
          <Button size="sm" className="h-9 shrink-0" onClick={save} disabled={busy || !!problem}>
            {busy ? <Loader2 className="animate-spin" /> : <BellRing />} {watch ? "Update" : "Set alert"}
          </Button>
        ) : (
          <SignInButton title="Get a fare alert" description="Sign in with Google and we'll email you when this fare drops below your price.">
            <Button size="sm" className="h-9 shrink-0"><BellRing /> Set alert</Button>
          </SignInButton>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-muted-foreground">Quick pick:</span>
        {STEPS.map((p) => {
          const v = roundTo100(price * (1 - p / 100));
          return (
            <button key={p} type="button" onClick={() => setValue(String(v))} aria-pressed={n === v}
              className={cn("h-7 rounded-full border px-2.5 text-[11px] font-medium transition-colors", n === v ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary hover:text-primary")}>
              {p}% off · {fmt(v)}
            </button>
          );
        })}
      </div>

      <p className={cn("mt-2 text-[11px]", problem ? "text-bad" : "text-muted-foreground")}>
        {problem || `Today's fare is ${fmt(price)}. Your price is ${fmt(saving)} (${Math.round((saving / price) * 100)}%) lower.`}
      </p>

      {watch && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-good/10 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-good"><Check className="size-3.5" /> Watching: we'll email you below {fmt(watch.threshold)}</span>
          <button type="button" onClick={stop} disabled={busy} className="font-medium text-muted-foreground hover:text-bad">Stop alert</button>
        </div>
      )}
    </div>
  );
}
