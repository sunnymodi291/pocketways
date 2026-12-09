"use client";

import { ArrowLeft, CalendarDays, Check, ListChecks, MapPin, MousePointerClick, Plus, Search, Settings2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { trackStep } from "@/lib/track";
import { DESTINATIONS } from "@/lib/catalog-store";
import { destOf } from "@/lib/engine";
import { MAX_DATES, MAX_DEST, isDay, type VoteMode } from "@/lib/hub";
import { useTrip } from "@/lib/store";
import { cn } from "@/lib/utils";
import { originOptions } from "./filters-panel";
import { Header } from "./header";
import { DestIcon, Dropdown } from "./kit";
import { SiteFooter } from "./site-footer";

type Range = { start: string; end: string };
/** "2026-12-25_2026-12-27,2027-01-23_2027-01-26" from the Long weekends page. */
const parseDates = (s: string): Range[] => s.split(",").map((p) => p.split("_")).filter((p) => isDay(p[0]) && isDay(p[1]) && p[1] >= p[0]).map(([start, end]) => ({ start, end })).slice(0, MAX_DATES);
const nice = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });

/** Start a group trip: name, where from, places and dates to vote on, and how people vote. */
export function HubNew({ from: fromQ, dates: datesQ }: { from: string; dates: string }) {
  const router = useRouter();
  const home = useTrip((s) => s.S.from);
  const [title, setTitle] = useState("");
  const [from, setFrom] = useState(fromQ || home);
  const [dests, setDests] = useState<string[]>([]);
  const [dates, setDates] = useState<Range[]>(() => parseDates(datesQ));
  const [mode, setMode] = useState<VoteMode>("multi");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => DESTINATIONS.filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 80), [q]);
  const today = new Date().toISOString().slice(0, 10);
  const ready = !!title.trim() && dests.length > 0;

  const submit = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/hub", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, from, dests, dates, mode }) });
      const j = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!r.ok || !j.id) throw new Error(j.error);
      trackStep("hub");
      router.push(`/hub/${j.id}`);
    } catch (e) { toast(e instanceof Error && e.message ? e.message : "Couldn't start the trip. Try again"); setBusy(false); }
  };
  const setRange = (i: number, k: keyof Range, v: string) => setDates((l) => l.map((r, j) => (j === i ? { ...r, [k]: v, ...(k === "start" && r.end < v ? { end: v } : {}) } : r)));

  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[1000px] px-4 pt-[92px] pb-16">
        <Link href="/hub" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Group trips</Link>
        <div className="rounded-2xl border border-line bg-gradient-to-br from-primary/[0.12] via-surface to-surface p-5 sm:p-7">
          <h1 className="text-[clamp(1.6rem,4vw,2.4rem)] leading-tight font-semibold tracking-tight">Start a group trip</h1>
          <p className="mt-1.5 max-w-[60ch] text-sm text-muted-foreground sm:text-base">You set the options, friends vote with one tap, no sign-in for them.</p>
        </div>

        <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <Step n={1} icon={Settings2} title="The basics">
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <label className="block"><span className="mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Trip name</span>
                  <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Goa with the gang" className="h-11 w-full rounded-xl border border-line bg-surface-2/50 px-3 text-sm outline-none focus:border-primary/60" />
                </label>
                <div className="block"><span className="mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Starting from</span>
                  <Dropdown label="Starting from" value={from} onChange={setFrom} options={originOptions()} triggerClassName="h-11 rounded-xl bg-surface-2/50 px-3" />
                </div>
              </div>
            </Step>

            <Step n={2} icon={MapPin} title="Places to vote on" aside={`${dests.length} of ${MAX_DEST}`}>
              {dests.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {dests.map((id) => (
                    <span key={id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 py-1 pr-1.5 pl-2.5 text-xs font-medium text-primary">{destOf(id)?.name ?? id}
                      <button type="button" onClick={() => setDests((l) => l.filter((x) => x !== id))} aria-label={`Remove ${destOf(id)?.name ?? id}`} className="grid size-4 place-items-center rounded-full hover:bg-primary/20"><X className="size-3" /></button>
                    </span>
                  ))}
                </div>
              )}
              <div className="relative mb-2"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search places" aria-label="Search places" className="h-10 w-full rounded-xl border border-line bg-surface-2/50 pr-3 pl-9 text-sm outline-none focus:border-primary/60" />
              </div>
              <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                {shown.map((d) => {
                  const on = dests.includes(d.id);
                  return (
                    <button key={d.id} type="button" aria-pressed={on} disabled={!on && dests.length >= MAX_DEST} onClick={() => setDests((l) => (on ? l.filter((x) => x !== d.id) : [...l, d.id]))}
                      className={cn("flex items-center gap-2 rounded-lg border p-2.5 text-left text-sm transition-colors disabled:opacity-40", on ? "border-primary bg-primary/10" : "border-line hover:border-primary/50")}>
                      <DestIcon d={d} className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{d.name}</span>{on && <Check className="size-4 shrink-0 text-primary" />}
                    </button>
                  );
                })}
                {!shown.length && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">No places match &quot;{q}&quot;.</p>}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Pick just one place and it is locked in straight away.</p>
            </Step>

            <Step n={3} icon={CalendarDays} title="Dates to vote on" aside={`optional · ${dates.length} of ${MAX_DATES}`}>
              <div className="space-y-2">
                {dates.map((r, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface-2/40 p-2">
                    <input type="date" min={today} value={r.start} onChange={(e) => setRange(i, "start", e.target.value)} aria-label="From" className="h-10 rounded-lg border border-line bg-surface px-2 text-sm" />
                    <span className="text-sm text-muted-foreground">to</span>
                    <input type="date" min={r.start || today} value={r.end} onChange={(e) => setRange(i, "end", e.target.value)} aria-label="To" className="h-10 rounded-lg border border-line bg-surface px-2 text-sm" />
                    <button type="button" onClick={() => setDates((l) => l.filter((_, j) => j !== i))} aria-label="Remove these dates" className="ml-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-2"><X className="size-4" /></button>
                  </div>
                ))}
                {dates.length < MAX_DATES && <button type="button" onClick={() => setDates((l) => [...l, { start: today, end: today }])} className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-dashed border-line px-3 text-sm text-muted-foreground hover:border-primary/60 hover:text-primary"><Plus className="size-4" /> Add dates</button>}
                {!dates.length && <p className="text-xs text-muted-foreground">Skip this if the dates are already decided. You can also start from the Leave planner to fill dates in for you.</p>}
              </div>
            </Step>

            <Step n={4} icon={MousePointerClick} title="How people vote">
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="How people vote">
                {([["multi", "Pick several", "Each person can back as many places and dates as they like. Good for finding what suits most people."], ["single", "One choice each", "Each person backs one place and one date. Tapping another moves their vote. Good for a clear winner."]] as const).map(([v, t, d]) => (
                  <button key={v} type="button" role="radio" aria-checked={mode === v} onClick={() => setMode(v)} className={cn("rounded-xl border p-3 text-left transition-colors", mode === v ? "border-primary bg-primary/10" : "border-line hover:border-primary/50")}>
                    <span className="flex items-center gap-2 text-sm font-semibold"><span className={cn("grid size-4 place-items-center rounded-full border", mode === v ? "border-primary bg-primary text-primary-foreground" : "border-line")}>{mode === v && <Check className="size-3" />}</span>{t}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{d}</span>
                  </button>
                ))}
              </div>
            </Step>
          </div>

          <aside className="rounded-2xl border border-line bg-surface p-4 lg:sticky lg:top-[92px]">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><ListChecks className="size-4 text-primary" /> Summary</h2>
            <dl className="space-y-2 text-sm">
              <Row k="Name" v={title.trim() || "Not set"} ok={!!title.trim()} />
              <Row k="Places" v={dests.length ? dests.map((id) => destOf(id)?.name ?? id).join(", ") : "Pick at least one"} ok={dests.length > 0} />
              <Row k="Dates" v={dates.length ? dates.map((r) => (r.start === r.end ? nice(r.start) : `${nice(r.start)} to ${nice(r.end)}`)).join(", ") : "None, to be decided"} ok={dates.length > 0} />
              <Row k="Voting" v={mode === "single" ? "One choice each" : "Pick several"} ok />
            </dl>
            <button type="button" disabled={busy || !ready} onClick={submit} className="mt-4 h-11 w-full rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-50">{busy ? "Starting…" : "Start the trip and get the link"}</button>
            {!ready && <p className="mt-2 text-xs text-muted-foreground">Add a name and at least one place to continue.</p>}
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

function Step({ n, icon: Icon, title, aside, children }: { n: number; icon: typeof MapPin; title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2.5 text-sm font-semibold">
        <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
        <span>{n}. {title}</span>
        {aside && <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{aside}</span>}
      </h2>
      {children}
    </section>
  );
}
function Row({ k, v, ok }: { k: string; v: string; ok: boolean }) {
  return <div className="flex gap-3"><dt className="w-14 shrink-0 text-muted-foreground">{k}</dt><dd className={cn("min-w-0 flex-1 break-words", !ok && "text-muted-foreground")}>{v}</dd></div>;
}
