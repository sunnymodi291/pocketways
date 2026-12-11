"use client";

import { Check, Plus, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { ORIGINS } from "@/lib/catalog-store";
import { MONTHS, destOf, fmt, originOf } from "@/lib/engine";
import { rankMeet, type MeetRow } from "@/lib/group-cost";
import { cn } from "@/lib/utils";
import { DestIcon, Dropdown } from "./kit";

export interface Person { id: string; name: string; from: string; budget: number; me: boolean }
const BUDGETS = [5000, 8000, 10000, 15000, 20000, 30000, 50000];
const label = "mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase";
const trigger = "h-11 rounded-xl bg-surface-2/50 px-3";
const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

/** Days and month the costs are worked out for: the locked dates, else the first option, else a 4 day trip this month. */
export function basisOf(dates: { id: string; start: string; end: string }[], lockedId?: string): { days: number; month: number; known: boolean } {
  const d = dates.find((x) => x.id === lockedId) ?? dates[0];
  if (!d) return { days: 4, month: new Date().getMonth() + 1, known: false };
  return { days: Math.min(30, Math.max(1, span(d.start, d.end))), month: Number(d.start.slice(5, 7)), known: true };
}

/** One line that says where the group stands, instead of several boxes of text. */
export function Verdict({ rows, people, days, month }: { rows: MeetRow[]; people: number; days: number; month: number }) {
  const solo = people === 1;
  const all = rows.filter((r) => r.all).length;
  const some = rows.filter((r) => r.fits > 0).length;
  const tone = all ? "good" : some ? "warn" : "bad";
  const title = all ? `${all} ${all === 1 ? "place fits" : "places fit"} ${solo ? "your budget" : "everyone's budget"}` : some ? "No place fits everyone's budget" : `No place fits ${solo ? "your budget" : "anyone's budget"}`;
  const text = all ? (solo ? "Add your friends to see which of these suit all of you." : "Best matches are at the top.") : some ? "These are the closest. A higher budget for someone, or a shorter trip, would help." : `For ${days} days in ${MONTHS[month - 1]} these are the cheapest. Raise the budget or shorten the trip.`;
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border p-3.5", tone === "good" ? "border-good/30 bg-good/10" : tone === "warn" ? "border-line bg-surface-2/50" : "border-bad/30 bg-bad/10")}>
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tone === "good" ? "bg-good/20 text-good" : tone === "warn" ? "bg-primary/15 text-primary" : "bg-bad/20 text-bad")}>{tone === "good" ? <Check className="size-4" /> : <Wallet className="size-4" />}</span>
      <div className="min-w-0 text-sm"><b className="block font-semibold">{title}</b><span className="text-muted-foreground">{text}</span>{solo && !all && <span className="mt-1 block text-muted-foreground">You&apos;re the only one here so far. Tap <b className="text-foreground">Invite on WhatsApp</b> and each friend&apos;s cost from their own city appears on every place.</span>}</div>
    </div>
  );
}

function PlaceRow({ row, people, month, best, rank }: { row: MeetRow; people: Person[]; month: number; best: boolean; rank: number }) {
  const solo = people.length === 1;
  const d = destOf(row.id);
  if (!d) return null;
  const by = new Map(people.map((p) => [p.id, p]));
  const top = best && row.fits > 0;
  const hrs = (h: number, mode: string) => (h ? ` · ${h < 10 ? h.toFixed(1).replace(".0", "") : Math.round(h)} h${mode ? ` by ${mode}` : ""}` : "");
  return (
    <li className={cn("p-4", top && "bg-primary/[0.06]")}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10"><DestIcon d={d} className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2"><b className="truncate text-[15px]">{d.name}</b>{top && <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">Best match</span>}</p>
          <p className="truncate text-xs text-muted-foreground">{d.state || d.country}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] text-muted-foreground">{solo ? "For you" : "Together"}</p>
          <b className="text-base tabular-nums">{fmt(row.total)}</b>
        </div>
        <span className="hidden w-6 shrink-0 text-right text-xs font-medium text-muted-foreground tabular-nums sm:block">#{rank}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-medium">
        <span className={cn("rounded-full px-2 py-0.5", row.all ? "bg-good/15 text-good" : row.fits ? "bg-surface-2 text-foreground" : "bg-bad/15 text-bad")}>{solo ? (row.all ? "Within budget" : "Over budget") : row.all ? "Fits everyone" : row.fits ? `Fits ${row.fits} of ${people.length}` : "Over every budget"}</span>
        {row.season === "peak" && <span className="rounded-full bg-good/15 px-2 py-0.5 text-good">Best in {MONTHS[month - 1]}</span>}
        {row.season === "off" && <span className="rounded-full bg-bad/15 px-2 py-0.5 text-bad">Off-season</span>}
      </div>
      <ul className="mt-3 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {row.costs.map((c) => {
          const p = by.get(c.id);
          if (!p) return null;
          const gap = c.within ? `${fmt(p.budget - c.cost)} spare` : `${fmt(c.cost - p.budget)} over`;
          // alone, the total above is already your cost, so this line only says where from and how far off budget
          return (
            <li key={c.id} className="grid grid-cols-[8px_minmax(0,1fr)_auto] items-center gap-x-2 text-sm sm:grid-cols-[8px_minmax(0,1fr)_auto_84px]">
              <span className={cn("size-2 rounded-full", c.within ? "bg-good" : "bg-bad")} aria-hidden />
              <span className="min-w-0 truncate">{solo ? <><b className="font-medium">From {originOf(p.from)?.name ?? p.from}</b><span className="text-xs text-muted-foreground">{hrs(c.hrs, c.mode)}</span></> : <><b className="font-medium">{p.me ? "You" : p.name}</b><span className="text-xs text-muted-foreground"> · {originOf(p.from)?.name ?? p.from}{hrs(c.hrs, c.mode)}</span></>}</span>
              {solo ? <span className={cn("text-xs font-medium tabular-nums", c.within ? "text-good" : "text-bad")}>{gap}</span> : (
                <>
                  <b className="shrink-0 tabular-nums">{fmt(c.cost)}</b>
                  <span className={cn("col-span-2 col-start-2 text-[11px] tabular-nums sm:col-span-1 sm:col-start-auto sm:text-right", c.within ? "text-good" : "text-bad")}>{gap}</span>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </li>
  );
}

/** Your own starting city, budget and (when not signed in) name. Saved as you change it. */
export function MyDetails({ myFrom, myBudget, onMine, children }: { myFrom: string; myBudget: number; onMine: (from: string, budget: number) => void; children?: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
      {children}
      <div className="block"><span className={label}>You start from</span>
        <Dropdown label="Your city" value={myFrom} onChange={(v) => onMine(v, myBudget)} placeholder="Choose a city" options={ORIGINS.map((o) => ({ v: o.id, label: o.name }))} triggerClassName={trigger} /></div>
      <div className="block"><span className={label}>Your budget</span>
        <Dropdown label="Your budget" value={String(myBudget)} onChange={(v) => onMine(myFrom, Number(v))} options={BUDGETS.concat(BUDGETS.includes(myBudget) ? [] : [myBudget]).sort((a, b) => a - b).map((n) => ({ v: String(n), label: fmt(n) }))} triggerClassName={trigger} /></div>
    </div>
  );
}

/** What each place costs each person, worked out here in the browser so a change shows at once. */
export function GroupCosts({ dests, dates, lockedDate, lockedDest, people, canAdd, onAdd, busy }: {
  dests: string[]; dates: { id: string; start: string; end: string }[]; lockedDate?: string; lockedDest?: string; people: Person[];
  canAdd: boolean; onAdd: (id: string) => void; busy: boolean;
}) {
  const [more4, setMore4] = useState(false); // a long list shows the best three until asked for the rest
  const basis = basisOf(dates, lockedDate);
  const who = useMemo(() => people.filter((p) => p.from && p.budget), [people]);
  const shown = lockedDest ? [lockedDest] : dests;
  const rows = useMemo(() => rankMeet(who, basis.days, basis.month, 99, shown), [who, basis.days, basis.month, shown]);
  const ranked = useMemo(() => [...rows].sort((a, b) => b.fits - a.fits || a.total - b.total), [rows]);
  const more = useMemo(() => (lockedDest || !canAdd || !who.length ? [] : rankMeet(who.slice(0, 8), basis.days, basis.month, 14).filter((r) => !dests.includes(r.id)).slice(0, 4)), [who, basis.days, basis.month, dests, canAdd, lockedDest]);
  if (!who.length) return <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted-foreground">Choose your city above to see what each place costs you.</p>;
  return (
    <div className="space-y-4">
      {who.length > 1 && <Verdict rows={ranked} people={who.length} days={basis.days} month={basis.month} />}
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">{(more4 || ranked.length <= 4 ? ranked : ranked.slice(0, 3)).map((r, i) => <PlaceRow key={r.id} best={who.length > 1 && i === 0} rank={i + 1} row={r} people={who} month={basis.month} />)}</ul>
      {ranked.length > 4 && <button type="button" onClick={() => setMore4((v) => !v)} className="w-full rounded-xl border border-line py-2.5 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary">{more4 ? "Show fewer places" : `Show all ${ranked.length} places`}</button>}
      <p className="text-xs text-muted-foreground">For {basis.days} days in {MONTHS[basis.month - 1]}{basis.known ? "" : " (until dates are set)"}. Only people with the link see these.</p>
      {more.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Other places that suit everyone</p>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            {more.map((r) => { const d = destOf(r.id); return d ? (
              <li key={r.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-line p-2.5">
                <span className="grid size-9 place-items-center rounded-lg bg-primary/10"><DestIcon d={d} className="size-4" /></span>
                <span className="min-w-0 flex-1"><b className="block truncate text-sm">{d.name}</b><span className="block truncate text-xs text-muted-foreground">{r.all ? "Fits everyone's budget" : `Fits ${r.fits} of ${who.length}`} · together {fmt(r.total)}</span></span>
                <button type="button" disabled={busy} onClick={() => onAdd(r.id)} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium hover:border-primary/60 hover:text-primary disabled:opacity-50"><Plus className="size-3.5" /> Add</button>
              </li>) : null; })}
          </ul>
        </div>
      )}
    </div>
  );
}
