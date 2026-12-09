"use client";

import { trackStep } from "@/lib/track";
import { CalendarRange, ChevronRight, Info, TrendingUp, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { computeResults, fmt, guideState, hrsLabel, MONTHS } from "@/lib/engine";
import { bestFirst, breakName, crowdOf, leaveWindows, ymd, type Break, type Holiday } from "@/lib/holidays";
import { iconByName } from "@/lib/icons";
import { useTrip } from "@/lib/store";
import { cn } from "@/lib/utils";
import { originOptions } from "./filters-panel";
import { PlannerLink } from "./planner-link";
import { Header } from "./header";
import { DestIcon, Dropdown } from "./kit";
import { SavedHost } from "./saved-host";
import { SiteFooter } from "./site-footer";

const BUDGETS = [5000, 10000, 15000, 25000, 50000];
const dateFmt = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
/** "Fri, 25 Dec to Sun, 27 Dec 2026": the year once at the end, on both dates when the break crosses New Year. */
const rangeFmt = (a: Date, b: Date) => `${dateFmt(a)}${a.getFullYear() !== b.getFullYear() ? ` ${a.getFullYear()}` : ""} to ${dateFmt(b)} ${b.getFullYear()}`;

function BreakCard({ b, from, budget }: { b: Break; from: string; budget: number }) {
  const month = b.start.getMonth() + 1;
  const { results } = useMemo(
    () => computeResults(guideState({ from, budget, budgetMode: "pp", days: b.days, month, travelers: 2, scope: b.days <= 3 ? "india" : "all", hideOff: true, maxTravel: Math.min(24, b.days * 7) }), {}),
    [from, budget, b.days, month],
  );
  const top = results.slice(0, 3);
  const moves = b.holidays.some((h) => h.moves);
  const crowd = crowdOf(b);
  return (
    <article className="rounded-xl border border-line bg-surface p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{breakName(b)}</h2>
          <p className="text-[13px] text-muted-foreground">{rangeFmt(b.start, b.end)} · {b.days} days</p>
        </div>
        <span className={cn("rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium", b.leave.length ? "border-warn/40 bg-warn/10 text-warn" : "border-good/30 bg-good/15 text-good")}>
          {b.leave.length ? `${b.leave.length} leave ${b.leave.length === 1 ? "day" : "days"} → ${b.days} days off` : "No leave needed"}
        </span>
      </header>
      {b.leave.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Take off: <b className="font-medium text-foreground">{b.leave.map(dateFmt).join(", ")}</b></p>}
      <p className={cn("mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs", crowd.level === "high" ? "bg-bad/10 text-bad" : crowd.level === "medium" ? "bg-warn/10 text-warn" : "bg-surface-2 text-muted-foreground")}>
        {crowd.level === "low" ? <Users className="mt-0.5 size-3.5 shrink-0" /> : <TrendingUp className="mt-0.5 size-3.5 shrink-0" />}
        <span><b className="font-semibold">{crowd.level === "high" ? "Very busy" : crowd.level === "medium" ? "Busy" : "Quieter"}.</b> {crowd.why}</span>
      </p>
      <Link href={`/hub/new?from=${from}&dates=${ymd(b.start)}_${ymd(b.end)}`} className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"><Users className="size-3.5" /> Plan this with friends</Link>
      {moves && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Info className="size-3.5 shrink-0" /> Festival dates can shift by a day. Confirm before booking.</p>}

      {top.length ? (
        <ul className="mt-3 space-y-1.5">
          {top.map((r) => {
            const I = iconByName(r.mode!.icon);
            return (
              <li key={r.d.id}>
                <PlannerLink href={`/#from=${from}&days=${b.days}&month=${month}&budget=${budget}&trip=${r.d.id}`}
                  className="group flex items-center gap-3 rounded-lg border border-line bg-surface-2/40 p-2.5 transition-colors hover:border-primary">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface"><DestIcon d={r.d} className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm font-semibold">{r.d.name}</b>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><I className="size-3.5" /> {hrsLabel(r.mode!.hrs)} · {MONTHS[month - 1].slice(0, 3)}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{fmt(r.cost.total)}</span>
                  <ChevronRight className="size-4 text-muted-foreground transition-colors group-hover:text-primary" />
                </PlannerLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 rounded-lg border border-dashed border-line p-3 text-center text-[13px] text-muted-foreground">Nothing fits this budget for {b.days} days. Try a higher budget.</p>
      )}
    </article>
  );
}

export function LongWeekends() {
  const home = useTrip((s) => s.S.from);
  const [from, setFrom] = useState(home);
  const [budget, setBudget] = useState(15000);
  const [leave, setLeave] = useState(2); // working days off the person can take
  const [order, setOrder] = useState<"best" | "soon">("best");
  const [now, setNow] = useState<Date | null>(null);
  /** null while loading; an empty list means the live feed was unavailable, so the built-in rules are used */
  const [feed, setFeed] = useState<Holiday[] | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    setNow(new Date()); // dates depend on today, so compute them in the browser
    fetch("/api/holidays")
      .then((r) => (r.ok ? r.json() : { holidays: [] }))
      .then((d: { holidays?: Holiday[] }) => { setFeed(d.holidays ?? []); setLive(!!d.holidays?.length); })
      .catch(() => setFeed([]));
  }, []);
  const breaks = useMemo(() => {
    if (!now || !feed) return [];
    const list = leaveWindows(now, 12, feed, leave);
    return order === "best" ? bestFirst(list) : list;
  }, [now, feed, leave, order]);

  return (
    <>
      <Header />
      <SavedHost />
      <main id="main" className="mx-auto w-full max-w-[960px] px-4 pt-[92px] pb-4">
        <p className="mb-4 text-[13px] text-muted-foreground"><Link href="/" className="transition-colors hover:text-primary">Home</Link> › Long weekends</p>
        <h1 className="flex items-center gap-3 text-[clamp(1.8rem,4vw,2.6rem)] leading-tight font-semibold tracking-tight">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><CalendarRange className="size-6" /></span>
          Long weekends
        </h1>
        <p className="mt-2 max-w-[60ch] text-muted-foreground">Tell us how many leave days you can take and we find the best windows in the next year, stretching your leave around public holidays. Each window shows the trips that fit your city and budget, and how busy it is likely to be.</p>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[220px_200px_200px]">
          <label><span className="mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Starting from</span><Dropdown label="Starting from" value={from} onChange={setFrom} options={originOptions()} /></label>
          <label><span className="mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Budget per person</span>
            <Dropdown label="Budget per person" value={String(budget)} onChange={(v) => setBudget(Number(v))} options={BUDGETS.map((b) => ({ v: String(b), label: fmt(b) }))} />
          </label>
          <label><span className="mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Leave you can take</span>
            <Dropdown label="Leave you can take" value={String(leave)} onChange={(v) => { setLeave(Number(v)); if (Number(v) > 0) trackStep("leave"); }} options={[0, 1, 2, 3, 4, 5].map((n) => ({ v: String(n), label: n === 0 ? "None (holidays only)" : `${n} working ${n === 1 ? "day" : "days"}` }))} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Order">
          {([["best", "Most days off first"], ["soon", "Soonest first"]] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setOrder(k)} aria-pressed={order === k} className={cn("h-8 rounded-full border px-3 text-xs font-medium transition-colors", order === k ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary/40 hover:text-foreground")}>{label}</button>
          ))}
          {!!breaks.length && <span className="text-xs text-muted-foreground">{breaks.length} windows in the next 12 months</span>}
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {!now || feed === null ? (
            Array.from({ length: 4 }, (_, i) => <div key={i} className="h-60 animate-pulse rounded-xl border border-line bg-surface" />)
          ) : breaks.length ? (
            breaks.map((b) => <BreakCard key={b.start.toISOString()} b={b} from={from} budget={budget} />)
          ) : (
            <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted-foreground md:col-span-2">No long weekends found in the next 12 months.</p>
          )}
        </div>
        <p className="mt-6 text-xs text-muted-foreground">{live ? "Holiday dates come from Google's public India holiday calendar and update on their own each year." : "Holiday dates use the built-in list because the live calendar could not be reached."} These are national holidays; state and regional holidays differ, so check your local calendar. Costs are estimates for two travellers.</p>
      </main>
      <SiteFooter />
    </>
  );
}