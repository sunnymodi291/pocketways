"use client";

import { EyeOff, Loader2, Plus, RefreshCw, TrendingUp, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Trend } from "@/lib/ai-draft";
import { isCovered, lakhs, monthsOf } from "@/lib/coverage";
import { cn } from "@/lib/utils";
import { Badge, EmptyState, MonthStrip } from "./ui";

export type Prefill = { name: string; countryCode?: string };
const DISMISSED = "tw-admin-dismissed-trends";
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const countryName = (code: string) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code; } catch { return code; } };

/** Trending destinations that are not covered yet. Ones you dismiss stay hidden on this device. */
export function useTrending(existingNames: string[]) {
  const [trends, setTrends] = useState<Trend[] | null>(null);
  const [suggested, setSuggested] = useState(0);
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => { // eslint-disable-line react-hooks/set-state-in-effect
    try { setDismissed(JSON.parse(localStorage.getItem(DISMISSED) || "[]")); } catch { /* ignore */ }
  }, []);
  const load = useCallback((refresh = false) => {
    setLoading(true);
    setError("");
    fetch(`/api/admin/trending${refresh ? "?refresh=1" : ""}`)
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Couldn't load trending places"); return j as { configured: boolean; trends: Trend[]; suggested?: number }; })
      .then((j) => { setConfigured(j.configured); setTrends(j.trends); setSuggested(j.suggested ?? j.trends.length); })
      .catch((e: Error) => { setError(e.message); setTrends((t) => t ?? []); })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(), [load]);

  const existing = useMemo(() => existingNames.map((name) => ({ name })), [existingNames]);
  // places added since the list was made drop out straight away
  const open = useMemo(() => (trends ?? []).filter((t) => !isCovered(t.name, existing)), [trends, existing]);
  const visible = useMemo(() => open.filter((t) => !dismissed.includes(norm(t.name))), [open, dismissed]);
  const dismiss = (t: Trend) => {
    const next = [...dismissed, norm(t.name)];
    setDismissed(next);
    try { localStorage.setItem(DISMISSED, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const covered = Math.max(0, suggested - open.length);
  return { visible, loaded: trends !== null, configured, error, loading, refresh: () => load(true), dismiss, suggested, covered };
}
export type Trending = ReturnType<typeof useTrending>;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Twelve bars, one per month, for the estimated share of the year's visitors. This month is outlined, the busiest is solid. */
function VisitorBars({ monthly, yearly }: { monthly: number[]; yearly?: number }) {
  const now = new Date().getMonth();
  const max = Math.max(...monthly);
  const peak = monthly.indexOf(max);
  const count = (i: number) => (yearly ? ` (about ${lakhs((yearly * monthly[i]) / 100)} visitors)` : "");
  return (
    <div>
      <div className="flex h-14 items-end gap-1" role="img" aria-label={`Estimated visitors by month. Busiest: ${MONTH[peak]}, about ${monthly[peak]} percent of the year.`}>
        {monthly.map((v, i) => (
          <div key={i} title={`${MONTH[i]}: about ${v}% of the year's visitors${count(i)}`} className="flex flex-1 flex-col items-center justify-end gap-1">
            <span className={cn("w-full rounded-t-[3px] transition-all", i === peak ? "bg-primary" : "bg-primary/35", i === now && "ring-1 ring-foreground/70")} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1" aria-hidden>
        {MONTH.map((m, i) => <span key={m} className={cn("flex-1 text-center text-[9px]", i === now ? "font-semibold text-foreground" : "text-muted-foreground")}>{m[0]}</span>)}
      </div>
    </div>
  );
}

function Card({ t, onAdd, onDismiss, compact }: { t: Trend; onAdd: () => void; onDismiss: () => void; compact?: boolean }) {
  const abroad = !!t.countryCode && t.countryCode !== "IN";
  const best = monthsOf(t.season);
  const now = new Date().getMonth();
  const inSeason = best.includes(now + 1);
  const peak = t.monthly ? t.monthly.indexOf(Math.max(...t.monthly)) : -1;
  const thisMonth = t.monthly?.[now];
  return (
    <li className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-primary/60">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><TrendingUp className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <b className="text-sm font-semibold">{t.name}</b>
            <Badge tone={abroad ? "primary" : "muted"}>{abroad ? "Abroad" : "India"}</Badge>
            {inSeason && <Badge tone="good">In season now</Badge>}
            <span className="text-xs text-muted-foreground">{[t.region, abroad ? countryName(t.countryCode) : ""].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}</span>
          </span>
          {t.why && <span className="mt-1 block text-[13px] text-muted-foreground">{t.why}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <Button type="button" size="sm" onClick={onAdd}><Plus /> Add</Button>
          <button type="button" onClick={onDismiss} aria-label={`Hide ${t.name}, not interested`} title="Hide this idea" className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"><EyeOff className="size-4" /></button>
        </span>
      </div>

      {(t.monthly || best.length > 0 || t.yearly) && (
        <div className={cn("mt-3 grid gap-x-6 gap-y-3 border-t border-line pt-3", !compact && t.monthly && "sm:grid-cols-[1fr_auto]")}>
          {!compact && t.monthly && (
            <div className="min-w-0">
              <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><Users className="size-3.5" /> Visitors by month <span className="font-normal">(AI estimate)</span></span>
              <VisitorBars monthly={t.monthly} yearly={t.yearly} />
            </div>
          )}
          <dl className="grid content-start gap-2 text-xs sm:min-w-[210px]">
            {t.yearly ? <div><dt className="text-muted-foreground">Visitors in a year</dt><dd className="text-sm font-semibold tabular-nums">about {lakhs(t.yearly)}</dd></div> : null}
            {peak >= 0 && t.monthly && <div><dt className="text-muted-foreground">Busiest month</dt><dd className="text-sm font-semibold">{MONTH[peak]}{t.yearly ? <span className="font-normal text-muted-foreground"> · about {lakhs((t.yearly * t.monthly[peak]) / 100)}</span> : null}</dd></div>}
            {thisMonth !== undefined && <div><dt className="text-muted-foreground">This month ({MONTH[now]})</dt><dd className="text-sm font-semibold">{t.yearly ? `about ${lakhs((t.yearly * thisMonth) / 100)}` : `${thisMonth}% of the year`}<span className="font-normal text-muted-foreground"> · {thisMonth}% of the year</span></dd></div>}
            {best.length > 0 && <div><dt className="mb-1 text-muted-foreground">Best time to go</dt><dd><MonthStrip best={best} /></dd></div>}
          </dl>
        </div>
      )}
    </li>
  );
}
/** Why the list is as short as it is. */
function Why({ tr }: { tr: Trending }) {
  if (!tr.loaded || !tr.suggested) return null;
  return (
    <p className="text-xs text-muted-foreground">
      The AI looked at {tr.suggested} ideas. {tr.covered > 0 ? `${tr.covered} ${tr.covered === 1 ? "is" : "are"} already covered by the places you have, so ` : ""}{tr.visible.length === 0 ? "nothing is left to add." : `${tr.visible.length} ${tr.visible.length === 1 ? "is" : "are"} new to you.`}
    </p>
  );
}

/** The full list, as its own page. */
export function TrendingSection({ tr, onAdd }: { tr: Trending; onAdd: (p: Prefill) => void }) {
  const [where, setWhere] = useState<"all" | "india" | "abroad">("all");
  const [order, setOrder] = useState<"visitors" | "now" | "found">("visitors");
  const now = new Date().getMonth();
  const shown = useMemo(() => {
    const list = tr.visible.filter((t) => where === "all" || (where === "india") === (!t.countryCode || t.countryCode === "IN"));
    const by = { visitors: (t: Trend) => t.yearly ?? -1, now: (t: Trend) => t.monthly?.[now] ?? -1, found: () => 0 }[order];
    return order === "found" ? list : [...list].sort((a, b) => by(b) - by(a));
  }, [tr.visible, where, order, now]);
  const WHERE: ["all" | "india" | "abroad", string][] = [["all", "All"], ["india", "In India"], ["abroad", "Abroad"]];
  const ORDER: ["visitors" | "now" | "found", string][] = [["visitors", "Most visitors"], ["now", "Busiest this month"], ["found", "As suggested"]];
  const chip = (on: boolean) => cn("h-9 rounded-full border px-3.5 text-xs font-medium transition-colors", on ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary");
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Why tr={tr} />
        <Button type="button" variant="outline" size="sm" onClick={tr.refresh} disabled={tr.loading}>{tr.loading ? <Loader2 className="animate-spin" /> : <RefreshCw />} Find new ideas</Button>
      </div>
      {tr.configured && tr.visible.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1" role="group" aria-label="Filter">
            {WHERE.map(([k, label]) => <button key={k} type="button" aria-pressed={where === k} onClick={() => setWhere(k)} className={chip(where === k)}>{label}</button>)}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Sort by</span>
            <div className="flex gap-1" role="group" aria-label="Sort">
              {ORDER.map(([k, label]) => <button key={k} type="button" aria-pressed={order === k} onClick={() => setOrder(k)} className={chip(order === k)}>{label}</button>)}
            </div>
          </div>
        </div>
      )}
      {!tr.configured ? (
        <EmptyState icon={TrendingUp} title="Turn on AI to see trending places" text="Add GROQ_API_KEY (a free key from console.groq.com) to your settings, then reload this page." />
      ) : !tr.loaded ? (
        <div className="space-y-2"><Skeleton className="h-36 w-full" /><Skeleton className="h-36 w-full" /><Skeleton className="h-36 w-full" /></div>
      ) : tr.error && !tr.visible.length ? (
        <EmptyState icon={TrendingUp} title="Couldn't load trending places" text={tr.error} action={<Button type="button" variant="outline" onClick={tr.refresh}>Try again</Button>} />
      ) : !shown.length ? (
        <EmptyState icon={TrendingUp} title={tr.visible.length ? "Nothing in this group" : "You have them all"} text={tr.visible.length ? "Try another filter." : "No trending places are missing right now. Press Find new ideas to ask again."}
          action={!tr.visible.length ? <Button type="button" variant="outline" onClick={tr.refresh} disabled={tr.loading}>Find new ideas</Button> : undefined} />
      ) : (
        <>
          <ul className="grid gap-3">{shown.map((t) => <Card key={t.name} t={t} onAdd={() => onAdd({ name: t.name, countryCode: t.countryCode })} onDismiss={() => tr.dismiss(t)} />)}</ul>
          <p className="mt-4 text-[11px] text-muted-foreground">Visitor numbers are the AI&apos;s estimates from general tourism knowledge, not official counts. Use them to compare months and places, not as exact figures.</p>
        </>
      )}
    </div>
  );
}
/** A short version for the overview: the first few, with a link to all. */
export function TrendingPreview({ tr, onAdd, onAll }: { tr: Trending; onAdd: (p: Prefill) => void; onAll: () => void }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><TrendingUp className="size-4 text-primary" /> Trending places to add{tr.configured && tr.loaded && tr.visible.length > 0 && <Badge tone="primary">{tr.visible.length}</Badge>}</h3>
        {tr.configured && tr.visible.length > 3 && <button type="button" onClick={onAll} className="text-xs font-medium text-primary hover:underline">See all {tr.visible.length}</button>}
      </div>
      {!tr.configured ? (
        <p className="mt-3 text-sm text-muted-foreground">Add a GROQ_API_KEY to see which places travellers want that you do not cover yet.</p>
      ) : !tr.loaded ? (
        <div className="mt-3 space-y-2"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
      ) : !tr.visible.length ? (
        <p className="mt-3 text-sm text-muted-foreground">{tr.error || `You cover everything that is trending right now${tr.suggested ? ` (${tr.suggested} ideas checked)` : ""}.`}</p>
      ) : (
        <>
          <ul className="mt-3 space-y-2">{tr.visible.slice(0, 3).map((t) => <Card compact key={t.name} t={t} onAdd={() => onAdd({ name: t.name, countryCode: t.countryCode })} onDismiss={() => tr.dismiss(t)} />)}</ul>
          <div className="mt-3"><Why tr={tr} /></div>
        </>
      )}
    </section>
  );
}