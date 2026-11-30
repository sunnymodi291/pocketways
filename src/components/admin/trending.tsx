"use client";

import { ChevronDown, Crown, EyeOff, Loader2, Plus, RefreshCw, TrendingUp, Undo2, Users } from "lucide-react";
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
  const dismiss = (t: Trend) => save([...dismissed, norm(t.name)]);
  const hidden = useMemo(() => open.filter((t) => dismissed.includes(norm(t.name))), [open, dismissed]);
  const save = (next: string[]) => { setDismissed(next); try { localStorage.setItem(DISMISSED, JSON.stringify(next)); } catch { /* ignore */ } };
  const restore = (t: Trend) => save(dismissed.filter((x) => x !== norm(t.name)));
  const restoreAll = () => save(dismissed.filter((x) => !hidden.some((t) => norm(t.name) === x)));
  // ideas the AI gave that are not in the list: places you already cover, and repeats
  const covered = Math.max(0, suggested - open.length);
  return { visible, hidden, loaded: trends !== null, configured, error, loading, refresh: () => load(true), dismiss, restore, restoreAll, suggested, covered };
}
export type Trending = ReturnType<typeof useTrending>;

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const CHART_H = 96; // pixels for the tallest bar

/**
 * Estimated share of the year's visitors for each month. Bars grow in, light up on hover or focus, and show the figure
 * for that month above the chart. Green bars are the best months to go, the busiest month has a crown, and this month
 * is marked underneath.
 */
function VisitorBars({ monthly, yearly, best }: { monthly: number[]; yearly?: number; best: number[] }) {
  const now = new Date().getMonth();
  const max = Math.max(...monthly);
  const peak = monthly.indexOf(max);
  const [sel, setSel] = useState<number | null>(null);
  const [grown, setGrown] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setGrown(true)); return () => cancelAnimationFrame(r); }, []);
  const shown = sel ?? peak;
  const count = (i: number) => (yearly ? lakhs((yearly * monthly[i]) / 100) : null);
  const tags = [shown === peak && "busiest month", shown === now && "this month", best.includes(shown + 1) && "good time to go"].filter(Boolean) as string[];

  return (
    <div onMouseLeave={() => setSel(null)}>
      {/* the figure for the month under the pointer, or the busiest month when nothing is */}
      <p className="mb-2 flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground" aria-live="polite">
        <b className="text-sm font-semibold text-foreground">{MONTH_FULL[shown]}</b>
        {count(shown) ? <span><b className="tabular-nums text-foreground">about {count(shown)}</b> visitors</span> : null}
        <span className="tabular-nums">{monthly[shown]}% of the year</span>
        {tags.length > 0 && <span className="text-primary">· {tags.join(" · ")}</span>}
      </p>
      <div className="relative">
        {[0.5, 1].map((g) => <span key={g} aria-hidden className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-line/70" style={{ bottom: g * CHART_H }} />)}
        <div className="relative flex items-end gap-1.5" style={{ height: CHART_H + 14 }} role="group" aria-label="Estimated visitors by month">
          {monthly.map((v, i) => {
            const h = Math.max(5, Math.round((v / max) * CHART_H));
            const good = best.includes(i + 1);
            const active = shown === i;
            return (
              <button key={i} type="button" onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)} onBlur={() => setSel(null)} onClick={() => setSel(i)}
                aria-label={`${MONTH_FULL[i]}: about ${v} percent of the year's visitors${count(i) ? `, about ${count(i)}` : ""}`}
                className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end outline-none">
                {i === peak && <Crown aria-hidden className="mb-0.5 size-3 text-warn" />}
                <span aria-hidden
                  className={cn("w-full rounded-t-md transition-[height,background-color,opacity,transform] duration-500 ease-[var(--ease)]",
                    good ? "bg-gradient-to-t from-good/60 to-good" : "bg-gradient-to-t from-primary/40 to-primary/80",
                    active ? "opacity-100 [transform:scaleX(1.12)]" : sel !== null ? "opacity-45" : "opacity-90", i === now && "ring-1 ring-foreground/60 ring-offset-1 ring-offset-surface")}
                  style={{ height: grown ? h : 0, transitionDelay: grown ? "0ms" : `${i * 25}ms` }} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-1.5 flex gap-1.5" aria-hidden>
        {MONTH.map((m, i) => (
          <span key={m} className={cn("relative flex-1 text-center text-[10px] transition-colors", shown === i ? "font-semibold text-foreground" : "text-muted-foreground")}>
            {m}
            {i === now && <span className="absolute top-full left-1/2 mt-0.5 size-1 -translate-x-1/2 rounded-full bg-foreground" />}
          </span>
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-good" /> Good time to go</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-primary/80" /> Other months</span>
        <span className="inline-flex items-center gap-1.5"><Crown className="size-3 text-warn" /> Busiest</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-1 rounded-full bg-foreground" /> Now</span>
      </p>
    </div>
  );
}
function Card({ t, onAdd, onDismiss, compact }: { t: Trend; onAdd: () => void; onDismiss: () => void; compact?: boolean }) {
  const abroad = !!t.countryCode && t.countryCode !== "IN";
  const best = monthsOf(t.season);
  const now = new Date().getMonth();
  const inSeason = best.includes(now + 1);
  return (
    <li className="rounded-xl border border-line bg-surface p-4 transition-colors hover:border-primary/60">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><TrendingUp className="size-5" /></span>
        <span className="min-w-[12rem] flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <b className="text-sm font-semibold">{t.name}</b>
            <Badge tone={abroad ? "primary" : "muted"}>{abroad ? "Abroad" : "India"}</Badge>
            {inSeason && <Badge tone="good">In season now</Badge>}
            <span className="text-xs text-muted-foreground">{[t.region, abroad ? countryName(t.countryCode) : ""].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}</span>
          </span>
          {t.why && <span className="mt-1 block text-[13px] text-muted-foreground">{t.why}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2 max-sm:w-full max-sm:pl-[3.25rem]">
          <Button type="button" size="sm" onClick={onAdd}><Plus /> Add</Button>
          <Button type="button" size="sm" variant="outline" onClick={onDismiss} aria-label={`Not now for ${t.name}`} title="Hide this idea. It stays hidden on this device.">Not now</Button>
        </span>
      </div>

      {(t.monthly || best.length > 0 || t.yearly) && (
        <div className={cn("mt-3 grid gap-x-6 gap-y-3 border-t border-line pt-3", !compact && t.monthly && "sm:grid-cols-[1fr_auto]")}>
          {!compact && t.monthly && (
            <div className="min-w-0">
              <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><Users className="size-3.5" /> Visitors by month <span className="font-normal">(AI estimate)</span></span>
              <VisitorBars monthly={t.monthly} yearly={t.yearly} best={best} />
            </div>
          )}
          <dl className="grid content-start gap-2 text-xs sm:min-w-[210px]">
            {t.yearly ? <div><dt className="text-muted-foreground">Visitors in a year</dt><dd className="text-sm font-semibold tabular-nums">about {lakhs(t.yearly)}</dd></div> : null}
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
  const parts = [
    `${tr.visible.length} new to you`,
    tr.hidden.length > 0 && `${tr.hidden.length} hidden by you`,
    tr.covered > 0 && `${tr.covered} already covered by your places, or repeats`,
  ].filter(Boolean);
  return <p className="text-xs text-muted-foreground">The AI looked at {tr.suggested} ideas: {parts.join(", ")}.</p>;
}
/** The full list, as its own page. */
export function TrendingSection({ tr, onAdd }: { tr: Trending; onAdd: (p: Prefill) => void }) {
  const [where, setWhere] = useState<"all" | "india" | "abroad">("all");
  const [order, setOrder] = useState<"visitors" | "now" | "found">("visitors");
  const [showHidden, setShowHidden] = useState(false);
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
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter">
            {WHERE.map(([k, label]) => <button key={k} type="button" aria-pressed={where === k} onClick={() => setWhere(k)} className={chip(where === k)}>{label}</button>)}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Sort by</span>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Sort">
              {ORDER.map(([k, label]) => <button key={k} type="button" aria-pressed={order === k} onClick={() => setOrder(k)} className={chip(order === k)}>{label}</button>)}
            </div>
          </div>
        </div>
      )}
      {tr.configured && tr.hidden.length > 0 && (
        <section className="mb-4 overflow-hidden rounded-xl border border-line bg-surface" aria-label="Hidden ideas">
          <button type="button" onClick={() => setShowHidden((s) => !s)} aria-expanded={showHidden}
            className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/60">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-foreground"><EyeOff className="size-4" /></span>
            <span className="min-w-0 flex-1">
              <b className="block text-sm font-semibold">Hidden ideas <Badge tone="muted" className="ml-1 align-middle">{tr.hidden.length}</Badge></b>
              <span className="block text-xs text-muted-foreground">{showHidden ? "These are kept out of the main list. Bring one back, or add it anyway." : "Ideas you pressed Not now on. Open to bring one back."}</span>
            </span>
            <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-300", showHidden && "rotate-180")} />
          </button>
          {showHidden && (
            <div className="tw-slide border-t border-line" style={{ "--dx": "0px" } as React.CSSProperties}>
              <ul className="divide-y divide-line">
                {tr.hidden.map((t) => (
                  <li key={t.name} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <b className="text-sm font-medium">{t.name}</b>
                      <span className="ml-2 text-xs text-muted-foreground">{[t.region, t.countryCode && t.countryCode !== "IN" ? countryName(t.countryCode) : ""].filter((x, i, a) => x && a.indexOf(x) === i).join(", ")}</span>
                      {t.why && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{t.why}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => tr.restore(t)}><Undo2 /> Bring back</Button>
                      <Button type="button" size="sm" onClick={() => onAdd({ name: t.name, countryCode: t.countryCode })}><Plus /> Add</Button>
                    </span>
                  </li>
                ))}
              </ul>
              {tr.hidden.length > 1 && (
                <div className="flex justify-end border-t border-line bg-surface-2/40 px-4 py-2.5">
                  <Button type="button" size="sm" variant="outline" onClick={tr.restoreAll}><Undo2 /> Bring all {tr.hidden.length} back</Button>
                </div>
              )}
            </div>
          )}
        </section>
      )}      {!tr.configured ? (
        <EmptyState icon={TrendingUp} title="Turn on AI to see trending places" text="Add GROQ_API_KEY (a free key from console.groq.com) to your settings, then reload this page." />
      ) : !tr.loaded ? (
        <div className="space-y-2"><Skeleton className="h-36 w-full" /><Skeleton className="h-36 w-full" /><Skeleton className="h-36 w-full" /></div>
      ) : tr.error && !tr.visible.length ? (
        <EmptyState icon={TrendingUp} title="Couldn't load trending places" text={tr.error} action={<Button type="button" variant="outline" onClick={tr.refresh}>Try again</Button>} />
      ) : !shown.length ? (
        <EmptyState icon={TrendingUp} title={tr.visible.length ? "Nothing in this group" : tr.hidden.length ? "Everything left is hidden" : "You have them all"} text={tr.visible.length ? "Try another filter." : tr.hidden.length ? "Show the ideas you hid above, or press Find new ideas." : "No trending places are missing right now. Press Find new ideas to ask again."}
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
        <p className="mt-3 text-sm text-muted-foreground">{tr.error || `You cover everything that is trending right now${tr.suggested ? ` (${tr.suggested} ideas checked)` : ""}.`}{tr.hidden.length > 0 && <> <button type="button" onClick={onAll} className="font-medium text-primary hover:underline">Review {tr.hidden.length} hidden</button></>}</p>
      ) : (
        <>
          <ul className="mt-3 space-y-2">{tr.visible.slice(0, 3).map((t) => <Card compact key={t.name} t={t} onAdd={() => onAdd({ name: t.name, countryCode: t.countryCode })} onDismiss={() => tr.dismiss(t)} />)}</ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><Why tr={tr} />{tr.hidden.length > 0 && <button type="button" onClick={onAll} className="text-xs font-medium text-primary hover:underline">Review {tr.hidden.length} hidden</button>}</div>
        </>
      )}
    </section>
  );
}