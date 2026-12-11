"use client";

import { ArrowDown, ArrowUp, Clock, Filter, MousePointerClick, Plus, Save, Trash2, X } from "lucide-react";
import { warm } from "./prefetch";
import { useEffect, useMemo, useState } from "react";
import { ColumnChart, TrendChart } from "@/components/charts";
import { Dropdown } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { EVENT_LABEL, EVENTS, PRESETS } from "@/lib/funnel";
import { DEVICE_NAME, sourceName } from "@/lib/source";
import { cn } from "@/lib/utils";
import { EmptyState, Segmented } from "./ui";

type Step = { id: string; count: number; fromPrev: number; fromFirst: number; lost: number; median: number | null; average: number | null };
type Brief = { id: string; at: number; source: string; device: string; reached: number; path: { e: string; secs: number }[] };
type Resp = {
  days: number; steps: string[]; window: number; source: string; device: string; by: string;
  result: { steps: Step[]; started: number; done: number; rate: number; medianTotal: number | null };
  previous: { started: number; done: number; rate: number };
  daily: { day: string; started: number; done: number }[];
  histogram: { label: string; n: number }[];
  breakdown: { key: string; counts: number[]; started: number; done: number; rate: number; medianTotal: number | null }[];
  dropped: Record<string, Brief[]>; converted: Brief[];
  sources: string[]; visits: number; legacy: number;
};
type Period = "7" | "30" | "90";
type Dev = "" | "mobile" | "tablet" | "desktop";
type Tab = "dropped" | "done" | "time" | "trend" | "split";

const fmtPct = (v: number) => (v === 0 ? "0%" : v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
const fmtTime = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${s % 60 ? ` ${s % 60}s` : ""}` : `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`);
const ago = (at: number) => { const s = Math.max(0, Math.floor(Date.now() / 1000) - at); return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };
const short = (day: string) => new Date(day + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const label = (e: string) => EVENT_LABEL[e] ?? e;
const WINDOWS = [{ v: "0", label: "Any time in the visit" }, { v: "60", label: "Within 1 minute" }, { v: "300", label: "Within 5 minutes" }, { v: "1800", label: "Within 30 minutes" }];
const SAVED = "pw-funnels";

const cache = new Map<string, Resp>();

/**
 * Funnels you build yourself. Pick the steps and their order, how long people have to finish, who to look at (a source,
 * a kind of screen) and the period. Every number counts visits that did the steps in that order; click a drop-off to
 * see exactly which visits stopped there and what they did instead.
 */
export function FunnelsSection() {
  const [steps, setSteps] = useState<string[]>(PRESETS[0].steps);
  const [period, setPeriod] = useState<Period>("30");
  const [win, setWin] = useState("0");
  const [source, setSource] = useState("");
  const [device, setDevice] = useState<Dev>("");
  const [tab, setTab] = useState<Tab>("dropped");
  const [dropAt, setDropAt] = useState(1);
  const [by, setBy] = useState<"source" | "device">("source");
  const [saved, setSaved] = useState<{ name: string; steps: string[] }[]>([]);
  const [name, setName] = useState("");
  const [d, setD] = useState<Resp | null | false>(null);
  const [known, setKnown] = useState<string[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => { try { setSaved(JSON.parse(localStorage.getItem(SAVED) ?? "[]")); } catch { /* none */ } }, []);
  const store = (list: typeof saved) => { setSaved(list); try { localStorage.setItem(SAVED, JSON.stringify(list)); } catch { /* full */ } };

  const splitting = tab === "split" ? by : "";
  const key = `${period}|${steps}|${win}|${source}|${device}|${splitting}`;
  useEffect(() => {
    let live = true;
    const hit = cache.get(key);
    if (hit) setD(hit);
    const t = setTimeout(() => {
      fetch(`/api/admin/funnel?days=${period}&steps=${steps.join(",")}&window=${win}&source=${encodeURIComponent(source)}&device=${device}&by=${splitting}`)
        .then(async (r): Promise<Resp | false> => { if (r.ok) return (await r.json()) as Resp; if (live) setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? ""); return false; })
        .then((j) => { if (j) cache.set(key, j); if (live) setD(j); })
        .catch(() => live && setD(false));
    }, hit ? 0 : 150);
    return () => { live = false; clearTimeout(t); };
  }, [key, period, steps, win, source, device, splitting]);
  useEffect(() => { if (d && !d.source && d.sources.length) setKnown(d.sources); }, [d]);
  // the other screens and periods load quietly, so switching to them is instant
  useEffect(() => {
    if (!d) return;
    const job = (p: string, dev: string) => ({ key: `${p}|${steps}|${win}|${source}|${dev}|${splitting}`, url: `/api/admin/funnel?days=${p}&steps=${steps.join(",")}&window=${win}&source=${encodeURIComponent(source)}&device=${dev}&by=${splitting}` });
    return warm([...["", "mobile", "tablet", "desktop"].map((dev) => job(period, dev)), ...["7", "30", "90"].map((p) => job(p, device))], cache as Map<string, unknown>);
  }, [d, period, steps, win, source, device, splitting]);
  useEffect(() => { setDropAt((i) => Math.min(Math.max(1, i), steps.length - 1)); }, [steps.length]);

  const free = useMemo(() => EVENTS.filter((e) => !steps.includes(e)), [steps]);
  const move = (i: number, by2: number) => setSteps((s) => { const n = [...s]; const j = i + by2; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const sourceOptions = [{ v: "all", label: "All sources" }, ...(known.length ? known : d ? d.sources : []).map((s) => ({ v: s, label: sourceName(s) }))];

  const dirty = !!(source || device);
  const setup = (
    <section className="rounded-xl border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <b className="flex items-center gap-2 text-sm"><Filter className="size-4 text-primary" /> Funnel</b>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => <button key={p.name} type="button" onClick={() => setSteps(p.steps)} className={cn("rounded-full border px-2.5 py-1 text-xs transition-colors", steps.join() === p.steps.join() ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary/50 hover:text-foreground")}>{p.name}</button>)}
          {saved.map((p) => (
            <span key={p.name} className={cn("inline-flex items-center rounded-full border text-xs", steps.join() === p.steps.join() ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground")}>
              <button type="button" onClick={() => setSteps(p.steps)} className="py-1 pr-1 pl-2.5 hover:text-foreground">{p.name}</button>
              <button type="button" aria-label={`Delete ${p.name}`} onClick={() => store(saved.filter((x) => x.name !== p.name))} className="px-1.5 py-1 hover:text-bad"><X className="size-3" /></button>
            </span>
          ))}
        </div>
      </header>

      <div className="px-4 py-4 sm:px-5">
        <span className="mb-2 block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Steps, in order</span>
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl border border-line bg-surface-2/40 p-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <Dropdown label={`Step ${i + 1}`} value={s} onChange={(v) => setSteps((x) => x.map((y, j) => (j === i ? v : y)))} options={[s, ...free].map((e) => ({ v: e, label: label(e) }))} triggerClassName="h-9 rounded-lg bg-surface px-2.5 text-sm" />
              </div>
              <span className="flex shrink-0 items-center">
                <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-30"><ArrowUp className="size-4" /></button>
                <button type="button" aria-label="Move later" disabled={i === steps.length - 1} onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-30"><ArrowDown className="size-4" /></button>
                <button type="button" aria-label="Remove step" disabled={steps.length <= 2} onClick={() => setSteps((x) => x.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-bad/10 hover:text-bad disabled:opacity-30"><Trash2 className="size-4" /></button>
              </span>
            </li>
          ))}
          {steps.length < 6 && free.length > 0 && (
            <li>
              <button type="button" onClick={() => setSteps((x) => [...x, free[0]])} className="flex h-full min-h-12 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-sm text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"><Plus className="size-4" /> Add step</button>
            </li>
          )}
        </ol>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
        <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
        <div className="w-48"><Dropdown label="Finish within" value={win} onChange={setWin} options={WINDOWS} triggerClassName="h-10 rounded-xl bg-surface-2/60 px-3 text-sm" /></div>
        <div className="w-40"><Dropdown label="Source" value={source || "all"} onChange={(v) => setSource(v === "all" ? "" : v)} options={sourceOptions} triggerClassName="h-10 rounded-xl bg-surface-2/60 px-3 text-sm" /></div>
        <Segmented<Dev> label="Screen" value={device} onChange={setDevice} options={[{ value: "", label: "All screens" }, { value: "mobile", label: "Mobile" }, { value: "tablet", label: "Tablet" }, { value: "desktop", label: "Desktop" }]} />
        {dirty && <button type="button" onClick={() => { setSource(""); setDevice(""); }} className="inline-flex h-10 items-center gap-1 rounded-xl px-2.5 text-sm text-muted-foreground hover:bg-surface-2 hover:text-foreground"><X className="size-4" /> Clear</button>}
        <form className="ml-auto flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); const n = name.trim().slice(0, 24); if (!n) return; store([...saved.filter((x) => x.name !== n), { name: n, steps }].slice(-8)); setName(""); }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this funnel" maxLength={24} className="h-10 w-36 rounded-xl border border-line bg-surface-2/60 px-3 text-sm outline-none focus:border-primary" />
          <button type="submit" disabled={!name.trim()} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm hover:border-primary/60 hover:text-primary disabled:opacity-40"><Save className="size-4" /> Save</button>
        </form>
      </div>
    </section>
  );

  const head = setup;
  if (d === null) return <div className="space-y-4">{head}<Skeleton className="h-28 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></div>;
  if (d === false) return <div className="space-y-4">{head}<div className="rounded-xl border border-line bg-surface"><EmptyState icon={MousePointerClick} title="Couldn't load the funnel" text={err || "Check that the database is connected, then reload."} /></div></div>;

  const r = d.result, p = d.previous;
  const last = r.steps[r.steps.length - 1];
  const dropList = d.dropped[String(dropAt)] ?? [];
  const delta = p.started ? r.rate - p.rate : null;
  const nothing = d.visits === 0;

  return (
    <div className="space-y-4">
      {head}

      {nothing ? (
        <div className="rounded-xl border border-line bg-surface"><EmptyState icon={MousePointerClick} title="No visits to follow yet" text={d.legacy ? `${d.legacy} earlier visits were counted before visits could be followed step by step, so they can't be used here. New visits appear within a minute.` : "Open the site in a private window (with Do Not Track off), do the steps, and they appear here within a minute."} /></div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Conversion" value={fmtPct(r.rate)} tone={r.rate > 0 ? "good" : undefined} sub={delta === null ? "nothing earlier to compare" : `${delta > 0 ? "▲" : delta < 0 ? "▼" : "•"} ${Math.abs(delta).toFixed(1)} pts vs previous ${d.days} days`} subTone={delta === null ? undefined : delta > 0 ? "good" : delta < 0 ? "bad" : undefined} />
            <Tile label="Started" value={String(r.started)} sub={`did "${label(d.steps[0])}"`} />
            <Tile label="Finished" value={String(r.done)} sub={`did "${label(d.steps[d.steps.length - 1])}"`} />
            <Tile label="Typical time" value={r.medianTotal === null ? "-" : fmtTime(r.medianTotal)} sub="first step to last, middle value" />
          </section>

          <section className="rounded-xl border border-line bg-surface">
            <header className="border-b border-line px-4 py-3"><b className="text-sm">Step by step</b><span className="ml-2 text-xs text-muted-foreground">visits that did the steps in this order</span></header>
            <ol className="px-4 py-4">
              {r.steps.map((s, i) => (
                <li key={`${s.id}${i}`}>
                  {i > 0 && (
                    <div className="my-1 ml-[13px] flex flex-wrap items-center gap-x-2.5 gap-y-1 border-l-2 border-dashed border-line py-2 pl-5 text-xs">
                      <button type="button" onClick={() => { setDropAt(i); setTab("dropped"); }} className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium transition-colors", s.lost ? "bg-bad/10 text-bad hover:bg-bad/20" : "bg-surface-2 text-muted-foreground")} title="See who dropped off here">
                        <ArrowDown className="size-3" /> {s.lost} dropped off ({fmtPct(100 - s.fromPrev)}) {s.lost > 0 && <span className="underline">see who</span>}
                      </button>
                      <span className="font-medium text-good tabular-nums">{fmtPct(s.fromPrev)} continued</span>
                      {s.median !== null && <span className="inline-flex items-center gap-1 text-muted-foreground" title={s.average !== null ? `average ${fmtTime(s.average)}` : undefined}><Clock className="size-3" /> usually {fmtTime(s.median)} later</span>}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", i === r.steps.length - 1 ? "bg-good/15 text-good" : "bg-primary/10 text-primary")}>{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3"><b className="truncate text-sm font-semibold">{label(s.id)}</b><span className="shrink-0 text-sm"><b className="text-lg tabular-nums">{s.count}</b> <span className="text-xs text-muted-foreground tabular-nums">{fmtPct(s.fromFirst)}</span></span></div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2" role="presentation"><div className={cn("h-full rounded-full transition-[width] duration-500", i === r.steps.length - 1 ? "bg-good" : "bg-primary")} style={{ width: `${Math.max(s.count ? 2 : 0, s.fromFirst)}%` }} /></div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-xl border border-line bg-surface">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <Segmented<Tab> label="Detail" value={tab} onChange={setTab} options={[{ value: "dropped", label: "Dropped off" }, { value: "done", label: "Finished" }, { value: "time", label: "Time to finish" }, { value: "trend", label: "Over time" }, { value: "split", label: "Breakdown" }]} />
            </header>

            {tab === "dropped" && (
              <div>
                <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-4 py-2.5 text-xs">
                  <span className="text-muted-foreground">Stopped before</span>
                  {d.steps.slice(1).map((s, i) => <button key={i} type="button" onClick={() => setDropAt(i + 1)} className={cn("rounded-full border px-2.5 py-1", dropAt === i + 1 ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:text-foreground")}>{i + 2}. {label(s)} <span className="tabular-nums">({r.steps[i + 1].lost})</span></button>)}
                </div>
                <Visits rows={dropList} steps={d.steps} empty="Nobody dropped off at this step." note="What they did instead is shown after the steps they completed." />
              </div>
            )}
            {tab === "done" && <Visits rows={d.converted} steps={d.steps} empty="Nobody has finished this funnel yet." />}
            {tab === "time" && (
              <div className="p-4">
                {r.done ? <><p className="mb-2 text-xs text-muted-foreground">How long finished visits took from "{label(d.steps[0])}" to "{label(d.steps[d.steps.length - 1])}".</p><ColumnChart data={d.histogram} unit="visits" height={160} /></> : <p className="py-8 text-center text-sm text-muted-foreground">Nobody has finished yet, so there is no time to show.</p>}
              </div>
            )}
            {tab === "trend" && (
              <div className="p-4">
                <p className="mb-2 text-xs text-muted-foreground">Of the visits that started on each day, the share that finished. Days with no starts show 0.</p>
                <TrendChart data={d.daily.map((x) => ({ label: short(x.day), n: x.started ? Math.round((x.done / x.started) * 1000) / 10 : 0 }))} unit="%" height={160} tone="text-good" />
                <p className="mt-2 text-xs text-muted-foreground tabular-nums">Busiest start day: {(() => { const m = d.daily.reduce((a, b) => (b.started > a.started ? b : a), d.daily[0]); return m.started ? `${short(m.day)} (${m.started} visits)` : "none"; })()}</p>
              </div>
            )}
            {tab === "split" && (
              <div>
                <div className="flex items-center gap-2 border-b border-line px-4 py-2.5"><span className="text-xs text-muted-foreground">Split by</span><Segmented<"source" | "device"> label="Split by" value={by} onChange={setBy} options={[{ value: "source", label: "Source" }, { value: "device", label: "Screen" }]} /></div>
                <Split rows={d.breakdown} steps={d.steps} by={by} />
              </div>
            )}
          </section>
          <p className="px-1 text-xs text-muted-foreground">Each visit is followed with a random word kept only in its browser tab. {last.count} of {r.started} finished. {d.legacy > 0 && `${d.legacy} earlier events were recorded before visits could be followed and are not included.`}</p>
        </>
      )}
    </div>
  );
}

function Tile({ label: l, value, sub, tone, subTone }: { label: string; value: string; sub: string; tone?: "good"; subTone?: "good" | "bad" }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{l}</span>
      <b className={cn("mt-1.5 block text-3xl leading-none font-semibold tabular-nums", tone === "good" && "text-good")}>{value}</b>
      <span className={cn("mt-2 block text-xs", subTone === "good" ? "text-good" : subTone === "bad" ? "text-bad" : "text-muted-foreground")}>{sub}</span>
    </div>
  );
}

/** Visits as rows: when, where from, and the path they took with the time of each step. */
function Visits({ rows, steps, empty, note }: { rows: Brief[]; steps: string[]; empty: string; note?: string }) {
  if (!rows.length) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {rows.map((v) => (
          <li key={v.id} className="space-y-1.5 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <b className="font-medium">{sourceName(v.source)}</b>
              <span className="text-xs text-muted-foreground">{ago(v.at)} · {DEVICE_NAME[v.device] ?? v.device}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {v.path.map((p, i) => {
                const idx = steps.indexOf(p.e);
                const inFunnel = idx >= 0 && idx < v.reached;
                return <span key={i} className={cn("rounded-md px-2 py-0.5 text-[11px] font-medium", inFunnel ? "bg-primary/10 text-primary" : "bg-surface-2 text-muted-foreground")}>{label(p.e)} <span className="opacity-70">{p.secs ? `+${fmtTime(p.secs)}` : ""}</span></span>;
              })}
            </div>
          </li>
        ))}
      </ul>
      {note && <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">{note} Blue means a step of this funnel; grey is something else they did.</p>}
    </>
  );
}

function Split({ rows, steps, by }: { rows: Resp["breakdown"]; steps: string[]; by: "source" | "device" }) {
  if (!rows.length) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing to split yet.</p>;
  const best = rows.filter((x) => x.started >= 3 && x.done > 0).sort((a, b) => b.rate - a.rate)[0]?.key;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[11px] tracking-wide text-muted-foreground uppercase">
            <th className="px-4 py-2 font-semibold">{by === "source" ? "Source" : "Screen"}</th>
            {steps.map((s, i) => <th key={i} className="px-2 py-2 text-right font-semibold" title={label(s)}>{i + 1}</th>)}
            <th className="px-2 py-2 text-right font-semibold">Typical</th>
            <th className="px-4 py-2 text-right font-semibold">Rate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((x) => (
            <tr key={x.key}>
              <td className="max-w-[160px] px-4 py-2.5"><b className="block truncate font-medium">{by === "device" ? (DEVICE_NAME[x.key] ?? x.key) : sourceName(x.key)}</b>{x.key === best && <span className="text-[10px] font-semibold tracking-wide text-good uppercase">Best converting</span>}</td>
              {x.counts.map((c, i) => <td key={i} className="px-2 py-2.5 text-right"><b className="block tabular-nums">{c}</b>{i > 0 && <span className="text-[11px] text-muted-foreground tabular-nums">{fmtPct(x.counts[i - 1] ? (c / x.counts[i - 1]) * 100 : 0)}</span>}</td>)}
              <td className="px-2 py-2.5 text-right text-muted-foreground tabular-nums">{x.medianTotal === null ? "-" : fmtTime(x.medianTotal)}</td>
              <td className="px-4 py-2.5 text-right"><span className={cn("inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", x.rate > 0 ? "bg-good/10 text-good" : "bg-surface-2 text-muted-foreground")}>{fmtPct(x.rate)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">Numbers under the steps are columns 1 to {steps.length} of the funnel; the small % is how many continued from the step before.</p>
    </div>
  );
}
