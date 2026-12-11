"use client";

import { Activity, AlertTriangle, Bot, ChevronRight, Gauge, Hourglass, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { DonutChart, NoData, TrendChart } from "@/components/charts";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Badge, EmptyArt, EmptyState, Pagination, Segmented, StatCard } from "./ui";

interface Group { calls: number; failed: number; tokens: number }
interface ModelGroup extends Group { prompt: number; completion: number; ms: number; retried: number; last: number }
interface Allow { at: number; model?: string; reqLeft: number | null; reqLimit: number | null; tokLeft: number | null; tokLimit: number | null }
interface Usage { calls: number; tokens: number; failed: number }
interface Row {
  id: number; at: number; source: string; note: string; model: string; ok: boolean; error: string; prompt: number; completion: number; ms: number; tried: number;
  reqLeft: number | null; reqLimit: number | null; tokLeft: number | null; tokLimit: number | null;
}
type Status = "all" | "ai" | "instant" | "failed";
/** Totals for one day, one feature and one model: the building block every number on the page is added up from. */
interface Cell { day: string; source: string; model: string; calls: number; failed: number; tokens: number; prompt: number; completion: number; okCalls: number; okMs: number; retried: number; last: number }
const NONE = { calls: 0, tokens: 0, failed: 0 }; // a reply from before these totals existed has none
interface Data {
  cells: Cell[];
  allowance: Allow | null;
  perModel: Allow[];
  lastMin: Usage; lastDay: Usage;
  recent: Row[];
  capped: boolean;
}

const SOURCE: Record<string, string> = { chat: "Waymate chat", assist: "Ask bar", draft: "Admin AI tools", other: "Other" };
const num = (n: number) => n.toLocaleString("en-IN");
const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n));
const when = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });
const ago = (s: number) => { const m = Math.max(0, Math.round((Date.now() / 1000 - s) / 60)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const shortDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const istDay = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(t);

/** A ring that shows how much of an allowance is left, coloured by how low it is. */
function Gauge2({ label, left, limit, note, used }: { label: string; left: number | null; limit: number | null; note: string; used?: string }) {
  if (left === null || limit === null || !limit) return null;
  const pct = Math.max(0, Math.min(100, (left / limit) * 100));
  const tone = pct < 15 ? "bad" : pct < 40 ? "warn" : "good";
  return (
    <div className="flex items-center gap-4">
      <div className="relative size-28 shrink-0">
        <DonutChart label={`${label}: ${Math.round(pct)}% left`} parts={[{ name: "Left", value: left, fill: tone === "bad" ? "fill-bad" : tone === "warn" ? "fill-warn" : "fill-good" }, { name: "Used", value: Math.max(0, limit - left), fill: "fill-surface-2" }].filter((p) => p.value > 0)} format={(n) => num(n)} className="size-28" />
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center"><b className={cn("text-lg leading-none tabular-nums", tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-good")}>{Math.round(pct)}%</b><span className="mt-0.5 text-[10px] text-muted-foreground">left</span></div>
      </div>
      <div className="min-w-0 text-sm">
        <p className="font-medium">{label}</p>
        <p className="tabular-nums text-muted-foreground">{num(left)} of {num(limit)} left</p>
        <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        {used && <p className="mt-0.5 text-xs font-medium">{used}</p>}
      </div>
    </div>
  );
}

/** Each model has its own allowance on Groq, so a model that is nearly out stands out here. */
function ModelAllowance({ rows }: { rows: Allow[] }) {
  const shown = (rows ?? []).filter((r) => r.model && r.model !== "none" && r.tokLimit);
  if (!shown.length) return null;
  return (
    <div>
      <h4 className="mb-3 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Each model has its own allowance</h4>
      <ul className="space-y-3">
        {shown.map((r) => {
          const pct = r.tokLimit ? Math.max(0, Math.min(100, ((r.tokLeft ?? 0) / r.tokLimit) * 100)) : 0;
          return (
            <li key={r.model}>
              <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium">{r.model}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{num(r.tokLeft ?? 0)} of {num(r.tokLimit!)} tokens · {ago(r.at)}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full", pct < 15 ? "bg-bad" : pct < 40 ? "bg-warn" : "bg-good")} style={{ width: `${pct}%` }} /></div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Colours for the slices of a ring, with a matching dot for its key. Written out in full so Tailwind keeps them. */
const SLICE = [
  { fill: "fill-primary", dot: "bg-primary" },
  { fill: "fill-blue", dot: "bg-blue" },
  { fill: "fill-good", dot: "bg-good" },
  { fill: "fill-warn", dot: "bg-warn" },
  { fill: "fill-muted-foreground", dot: "bg-muted-foreground" },
];

/** A ring with a number in the middle, and a key beside it that says what each slice is. */
function Ring({ title, centre, sub, parts, rows }: { title: string; centre: string; sub: string; parts: { name: string; value: number; fill: string }[]; rows: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-5 py-2">
      <div className="relative size-40 shrink-0">
        <DonutChart label={title} parts={parts} format={(n) => `${num(n)} tokens`} className="size-40" />
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center"><b className="text-xl leading-none tabular-nums">{centre}</b><span className="mt-1 text-[11px] text-muted-foreground">{sub}</span></div>
      </div>
      <ul className="min-w-[240px] flex-1 space-y-4">{rows}</ul>
    </div>
  );
}

function Table({ title, rows }: { title: string; rows: { name: string; g: Group }[] }) {
  const total = rows.reduce((a, r) => a + r.g.tokens, 0);
  const parts = rows.map((r, i) => ({ name: r.name, value: r.g.tokens, fill: SLICE[i % SLICE.length].fill })).filter((p) => p.value > 0);
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {rows.length ? (
        <Ring title={title} centre={compact(total)} sub="tokens" parts={parts.length ? parts : [{ name: "None", value: 1, fill: "fill-surface-2" }]} rows={rows.map((r, i) => (
          <li key={r.name} className="text-sm">
            <div className="flex items-center gap-2"><span className={cn("size-2.5 shrink-0 rounded-full", SLICE[i % SLICE.length].dot)} /><span className="min-w-0 flex-1 truncate font-medium">{r.name}</span><span className="tabular-nums text-muted-foreground">{total ? Math.round((r.g.tokens / total) * 100) : 0}%</span></div>
            <p className="mt-0.5 pl-[18px] text-xs text-muted-foreground">{compact(r.g.tokens)} tokens · {num(r.g.calls)} {r.g.calls === 1 ? "call" : "calls"}{r.g.failed ? ` · ${r.g.failed} failed` : ""}</p>
          </li>
        ))} />
      ) : <NoData />}
    </section>
  );
}

/** A plain verdict on the allowance, from the most recent numbers Groq reported. */
function health(a: Allow): { text: string; cls: string } {
  const tok = a.tokLimit ? (a.tokLeft ?? 0) / a.tokLimit : 1;
  const req = a.reqLimit ? (a.reqLeft ?? 0) / a.reqLimit : 1;
  const low = Math.min(tok, req);
  if (low < 0.15) return { text: req < tok ? "Almost out of calls for today. Waymate will start saying it is busy." : "Almost out of tokens for this minute. Questions asked right now may be told the assistant is busy.", cls: "bg-bad/10 text-bad" };
  if (low < 0.4) return { text: "Getting low. A few more questions in the same minute could hit the limit.", cls: "bg-warn/10 text-warn" };
  return { text: "Plenty left. No limit is close.", cls: "bg-good/10 text-good" };
}

/** One entry per model: its share of the tokens, what it cost, how fast and how reliable it was. */
function ModelTable({ rows, total }: { rows: (ModelGroup & { model: string })[]; total: number }) {
  const used = rows.filter((m) => m.model !== "none");
  const parts = used.map((m, i) => ({ name: m.model || "(none reached)", value: m.tokens, fill: SLICE[i % SLICE.length].fill })).filter((p) => p.value > 0);
  const instant = rows.find((m) => m.model === "none");
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h3 className="mb-3 text-sm font-semibold">By model</h3>
      {used.length ? (
        <Ring title="Tokens by model" centre={compact(total)} sub="tokens" parts={parts.length ? parts : [{ name: "None", value: 1, fill: "fill-surface-2" }]} rows={used.map((m, i) => {
          const share = total ? Math.round((m.tokens / total) * 100) : 0;
          const okRate = m.calls ? Math.round(((m.calls - m.failed) / m.calls) * 100) : 100;
          return (
            <li key={m.model} className="text-sm">
              <div className="flex items-center gap-2"><span className={cn("size-2.5 shrink-0 rounded-full", SLICE[i % SLICE.length].dot)} /><span className="min-w-0 flex-1 truncate font-medium" title={m.model}>{m.model || "(none reached)"}</span><span className="tabular-nums text-muted-foreground">{share}%</span></div>
              <p className="mt-0.5 pl-[18px] text-xs text-muted-foreground">{num(m.calls)} {m.calls === 1 ? "call" : "calls"} · {compact(m.prompt)} sent, {compact(m.completion)} written · about {compact(Math.round(m.tokens / Math.max(1, m.calls)))} a call · {(m.ms / 1000).toFixed(1)}s average · {okRate}% worked{m.failed ? ` (${m.failed} failed)` : ""}{m.retried ? ` · ${m.retried} needed another model` : ""} · last used {ago(m.last)}</p>
            </li>
          );
        })} />
      ) : <NoData />}
      {instant && <p className="mt-4 border-t border-line pt-3 text-xs text-muted-foreground">{num(instant.calls)} more answered without the AI (greetings and repeat questions), last {ago(instant.last)}. They cost no tokens.</p>}
    </section>
  );
}

const NOTE: Record<string, string> = { local: "Instant reply, no AI", cached: "Repeat answer, no AI", weather: "Weather question", fare: "Flight fare question", booking: "Booking question", place: "Question about a place", general: "General question", text: "Destination details" };
/** What a call was for, in plain words. The same note can mean different things for different features. */
const WHAT: Record<string, Record<string, string>> = { draft: { place: "Find trending places to add", text: "Fill in a destination's details" } };
const what = (source: string, note: string) => WHAT[source]?.[note] ?? NOTE[note] ?? (note || "AI call");
const fullTime = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });

/** What happened in one call, grouped so it reads top to bottom: what it was, what it cost, and what Groq has left. */
function Detail({ r }: { r: Row }) {
  const total = r.prompt + r.completion;
  const instant = r.model === "none";
  const secs = r.ms / 1000;
  const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div className="min-w-0">
      <h4 className="mb-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h4>
      <dl className="space-y-1.5 text-sm">{children}</dl>
    </div>
  );
  const Line = ({ k, v }: { k: string; v: React.ReactNode }) => (<div className="flex items-baseline justify-between gap-4"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></div>);
  const reported = r.reqLeft !== null && r.reqLimit !== null && r.tokLeft !== null && r.tokLimit !== null;

  return (
    <div className="mx-4 mb-3 rounded-xl border border-line border-l-4 border-l-primary bg-surface p-4">
      <p className="text-sm"><b>{what(r.source, r.note)}</b>{" "}<span className="text-muted-foreground">· {SOURCE[r.source] ?? r.source} · {fullTime(r.at)}</span></p>

      {instant ? (
        <p className="mt-3 rounded-lg bg-surface-2/60 p-3 text-sm text-muted-foreground">{r.note === "cached" ? "This question was asked before, so the saved answer was sent back." : "This was answered on the spot, without calling the AI."} No tokens were used and the Groq allowance was not touched.</p>
      ) : (
        <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          <Group title="Cost">
            <Line k="Sent to the AI" v={`${num(r.prompt)} tokens`} />
            <Line k="Written back" v={`${num(r.completion)} tokens`} />
            <Line k="Total" v={`${num(total)} tokens`} />
          </Group>
          <Group title="Model and speed">
            <Line k="Model used" v={<span className="break-all">{r.model || "none reached"}</span>} />
            <Line k="Models tried" v={r.tried > 1 ? `${r.tried} (earlier ones were full or failed)` : "1 (the first worked)"} />
            <Line k="Time taken" v={`${secs.toFixed(2)}s`} />
            {r.completion > 0 && secs > 0 && <Line k="Writing speed" v={`${Math.round(r.completion / secs)} tokens a second`} />}
          </Group>
          {reported && (
            <Group title="Groq allowance after this call">
              <Line k="Requests left today" v={`${num(r.reqLeft!)} of ${num(r.reqLimit!)}`} />
              <Line k="Tokens left this minute" v={`${num(r.tokLeft!)} of ${num(r.tokLimit!)}`} />
            </Group>
          )}
        </div>
      )}

      {!r.ok && <p className="mt-4 rounded-lg border border-bad/30 bg-bad/10 p-3 text-sm text-bad"><b>It failed.</b> {r.error || "No reason was recorded."}</p>}
      <p className="mt-3 text-xs text-muted-foreground">Call number {r.id}. Only these counts are saved, not the question or the answer.</p>
    </div>
  );
}

/** How Waymate and the other AI features are doing: tokens used, success rate, what is left of the Groq allowance, and the latest calls. */
export function WaymateSection() {
  const [days, setDays] = useState<"7" | "30" | "90">("30");
  const [source, setSource] = useState<"all" | "chat" | "assist" | "draft">("all");
  const [status, setStatus] = useState<Status>("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState<"25" | "50" | "100">("25");
  const [open, setOpen] = useState<number | null>(null);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);

  // One request for everything. The range, the feature and the log's filter are all applied here, so clicking them is instant.
  useEffect(() => {
    let off = false;
    fetch("/api/admin/ai", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then((j: Data) => { if (!off) setD(j); }).catch(() => { if (!off) setErr(true); });
    return () => { off = true; };
  }, []);
  useEffect(() => { setPage(1); setOpen(null); }, [days, source, status, size]);

  // Everything below is added up from the per-day totals for the chosen range and feature.
  const view = useMemo(() => {
    const first = istDay(Date.now() - (Number(days) - 1) * 86_400_000);
    const cut = Date.now() / 1000 - Number(days) * 86_400;
    const inRange = (d?.cells ?? []).filter((c) => c.day >= first);
    const mine = source === "all" ? inRange : inRange.filter((c) => c.source === source);
    const sum = (list: Cell[]) => list.reduce((a, c) => ({ calls: a.calls + c.calls, failed: a.failed + c.failed, tokens: a.tokens + c.tokens, prompt: a.prompt + c.prompt, completion: a.completion + c.completion, okCalls: a.okCalls + c.okCalls, okMs: a.okMs + c.okMs, retried: a.retried + c.retried, last: Math.max(a.last, c.last) }), { calls: 0, failed: 0, tokens: 0, prompt: 0, completion: 0, okCalls: 0, okMs: 0, retried: 0, last: 0 });
    const group = <K extends "model" | "source">(key: K, list: Cell[]) => [...new Set(list.map((c) => c[key] as string))].map((v) => { const g = sum(list.filter((c) => c[key] === v)); return { [key]: v, ...g, ms: g.okCalls ? Math.round(g.okMs / g.okCalls) : 0 } as Record<K, string> & ReturnType<typeof sum> & { ms: number }; }).sort((x, y) => y.tokens - x.tokens);
    const all = sum(mine);
    const daily = [...new Set(mine.map((c) => c.day))].sort().map((day) => ({ day, tokens: sum(mine.filter((c) => c.day === day)).tokens }));
    return { total: { ...all, ms: all.okCalls ? Math.round(all.okMs / all.okCalls) : 0 }, byModel: group("model", mine), bySource: group("source", inRange), daily, rows: (d?.recent ?? []).filter((r) => r.at >= cut && (source === "all" || r.source === source)) };
  }, [d, days, source]);
  const shownRows = useMemo(() => view.rows.filter((r) => (status === "failed" ? !r.ok : status === "instant" ? r.model === "none" : status === "ai" ? r.model !== "none" : true)), [view, status]);

  const series = useMemo(() => {
    const n = Number(days);
    const by = new Map(view.daily.map((x) => [x.day, x]));
    return Array.from({ length: n }, (_, i) => { const day = istDay(Date.now() - (n - 1 - i) * 86_400_000); return { day, label: shortDay(day), n: by.get(day)?.tokens ?? 0 }; });
  }, [view, days]);

  if (err && !d) return <EmptyState icon={AlertTriangle} title="Couldn't load the AI log" text="Check the database connection and try again." />;
  if (!d) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-52" /></div>;

  const t = view.total;
  const okRate = t.calls ? Math.round(((t.calls - t.failed) / t.calls) * 100) : 100;
  const today = view.daily.find((x) => x.day === istDay(Date.now()));
  const sz = Number(size);
  const pageRows = shownRows.slice((page - 1) * sz, page * sz);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Time range" value={days} onChange={setDays} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
        <Segmented label="Where from" value={source} onChange={setSource} options={[{ value: "all", label: "All" }, { value: "chat", label: "Waymate" }, { value: "assist", label: "Ask bar" }, { value: "draft", label: "Admin tools" }]} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Zap} label="Tokens used" value={compact(t.tokens)} note={`${compact(t.prompt)} sent · ${compact(t.completion)} written${today ? ` · ${compact(today.tokens)} today` : ""}`} />
        <StatCard icon={Bot} label="AI calls" value={num(t.calls)} note={t.calls ? `${compact(Math.round(t.tokens / t.calls))} tokens a call on average` : "No calls in this range"} />
        <StatCard icon={Activity} label="Worked" value={`${okRate}%`} note={t.failed ? `${num(t.failed)} failed${t.retried ? ` · ${num(t.retried)} needed another model` : ""}` : "Nothing failed"} />
        <StatCard icon={Hourglass} label="Speed" value={t.ms ? `${(t.ms / 1000).toFixed(1)}s` : "–"} note="Average time to answer" />
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="mb-1 text-sm font-semibold">Tokens per day</h3>
        <p className="mb-3 text-xs text-muted-foreground">Tokens are what Groq counts and limits: the question and facts sent, plus the answer written. Days are in India time.</p>
        {series.some((x) => x.n > 0) ? <TrendChart data={series} unit="tokens" height={170} /> : <NoData />}
      </section>

      <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Gauge className="size-4 text-primary" /> Groq allowance</h3>
          {d.allowance ? (
            <div className="space-y-4">
              <p className={cn("rounded-lg px-3 py-2 text-sm", health(d.allowance).cls)}>{health(d.allowance).text}</p>
              <div className="grid gap-6 lg:grid-cols-3 lg:divide-x lg:divide-line">
                <Gauge2 label="Requests today" left={d.allowance.reqLeft} limit={d.allowance.reqLimit} note="Groq's free plan allows a fixed number of calls a day." used={`Used in the last 24 hours: ${num((d.lastDay ?? NONE).calls)} calls, ${compact((d.lastDay ?? NONE).tokens)} tokens`} />
                <div className="lg:pl-6"><Gauge2 label="Tokens this minute" left={d.allowance.tokLeft} limit={d.allowance.tokLimit} note="Tokens left in the current minute. This refills quickly." used={`Used in the last minute: ${num((d.lastMin ?? NONE).calls)} calls, ${compact((d.lastMin ?? NONE).tokens)} tokens`} /></div>
                <div className="lg:pl-6"><ModelAllowance rows={d.perModel ?? []} /></div>
              </div>
              <p className="text-xs text-muted-foreground">As reported by Groq on the latest call, {ago(d.allowance.at)}{d.allowance.model && d.allowance.model !== "none" ? ` (${d.allowance.model})` : ""}. It only updates when a call is made, so an older number may be out of date.</p>
            </div>
          ) : <p className="text-sm text-muted-foreground">Shown after the next AI call, when Groq reports it.</p>}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <ModelTable rows={view.byModel} total={t.tokens} />
        <Table title="By feature" rows={view.bySource.map((x) => ({ name: SOURCE[x.source] ?? x.source, g: x }))} />
      </div>

      <section className="rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 pb-3">
          <div>
            <h3 className="text-sm font-semibold">Call log</h3>
            <span className="text-xs text-muted-foreground">Click a call for its full details. Counts only: what people ask and what Waymate answers is not saved.{d.capped ? " Showing the newest 1,000 calls." : ""}</span>
          </div>
          <div className="w-full sm:w-auto"><Segmented fill label="Which calls" value={status} onChange={setStatus} options={[{ value: "all", label: "All" }, { value: "ai", label: "AI calls" }, { value: "instant", label: "Instant" }, { value: "failed", label: "Failed" }]} /></div>
        </div>
        {shownRows.length ? (
          <div className={cn("transition-opacity", busy && "opacity-60")}>
            <p className="mx-4 mb-3 rounded-lg bg-surface-2/50 px-3 py-2 text-xs text-muted-foreground"><b className="text-foreground">Tokens</b> are the small pieces of text Groq counts and limits (about 4 letters each). <b className="text-foreground">Sent</b> is everything given to the AI: the question, the chat so far and the facts about places. <b className="text-foreground">Written</b> is the answer it wrote back. <b className="text-foreground">Total</b> is the two added up, and it is what uses your allowance. A dash means no AI was used, so it cost nothing.</p>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="text-[11px] tracking-wide text-muted-foreground uppercase">
                  <tr><th className="w-8 py-2 pl-4" /><th className="px-2 py-2 font-semibold">When</th><th className="px-2 py-2 font-semibold">From</th><th className="px-2 py-2 font-semibold">Model</th><th className="px-2 py-2 text-right font-semibold" title="Tokens sent to the AI: the question, the chat so far, and the facts about places"><span className="block">Sent</span><span className="block text-[10px] font-normal tracking-normal normal-case">tokens in</span></th><th className="px-2 py-2 text-right font-semibold" title="Tokens the AI wrote back as its answer"><span className="block">Written</span><span className="block text-[10px] font-normal tracking-normal normal-case">tokens out</span></th><th className="px-2 py-2 text-right font-semibold" title="Sent plus written. This is what counts against Groq's limit"><span className="block">Total</span><span className="block text-[10px] font-normal tracking-normal normal-case">tokens used</span></th><th className="px-2 py-2 text-right font-semibold" title="How long the AI took to answer"><span className="block">Time</span><span className="block text-[10px] font-normal tracking-normal normal-case">to answer</span></th><th className="px-4 py-2 font-semibold">Result</th></tr>
                </thead>
                <tbody>
                  {pageRows.map((r) => {
                    const isOpen = open === r.id;
                    return (
                      <FragmentRow key={r.id} open={isOpen} onToggle={() => setOpen(isOpen ? null : r.id)} detail={<Detail r={r} />}>
                        <td className="py-2 pl-4"><ChevronRight className={cn("size-4 text-muted-foreground transition-transform", isOpen && "rotate-90 text-foreground")} /></td>
                        <td className="px-2 py-2 whitespace-nowrap text-muted-foreground">{when(r.at)}</td>
                        <td className="px-2 py-2 whitespace-nowrap">{SOURCE[r.source] ?? r.source}{r.note && <span className="ml-1.5 text-xs text-muted-foreground">{what(r.source, r.note)}</span>}</td>
                        <td className="max-w-[180px] truncate px-2 py-2 text-xs text-muted-foreground" title={r.model}>{r.model && r.model !== "none" ? r.model : "–"}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{r.model === "none" ? <span className="text-muted-foreground">–</span> : num(r.prompt)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{r.model === "none" ? <span className="text-muted-foreground">–</span> : num(r.completion)}</td>
                        <td className="px-2 py-2 text-right font-medium tabular-nums">{r.model === "none" ? <span className="font-normal text-muted-foreground">–</span> : num(r.prompt + r.completion)}</td>
                        <td className="px-2 py-2 text-right whitespace-nowrap tabular-nums">{r.model === "none" ? <span className="text-muted-foreground">–</span> : `${(r.ms / 1000).toFixed(1)}s`}</td>
                        <td className="px-4 py-2">{r.ok ? <Badge tone={r.model === "none" ? "muted" : "good"}>{r.model === "none" ? "Instant" : r.tried > 1 ? `OK · ${r.tried} models` : "OK"}</Badge> : <Badge tone="bad">Failed</Badge>}</td>
                      </FragmentRow>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-line border-t border-line md:hidden">
              {pageRows.map((r) => {
                const isOpen = open === r.id;
                const instant = r.model === "none";
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} aria-expanded={isOpen} className={cn("flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors active:bg-surface-2/50", isOpen && "bg-surface-2/30")}>
                      <ChevronRight className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90 text-foreground")} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{SOURCE[r.source] ?? r.source}{r.note && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{what(r.source, r.note)}</span>}</span>
                          {r.ok ? <Badge tone={instant ? "muted" : "good"}>{instant ? "Instant" : r.tried > 1 ? `OK · ${r.tried} models` : "OK"}</Badge> : <Badge tone="bad">Failed</Badge>}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{when(r.at)}{!instant && `  · ${(r.ms / 1000).toFixed(1)}s`}</span>
                        {instant ? <span className="mt-1 block text-xs text-muted-foreground">No AI used, no tokens</span> : (
                          <span className="mt-1.5 flex flex-wrap items-baseline gap-x-3 text-xs text-muted-foreground tabular-nums">
                            <span><b className="text-sm text-foreground">{num(r.prompt + r.completion)}</b> tokens</span>
                            <span>{num(r.prompt)} sent</span>
                            <span>{num(r.completion)} written</span>
                          </span>
                        )}
                        {!instant && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{r.model}</span>}
                      </span>
                    </button>
                    {isOpen && <div className="bg-surface-2/20 pt-1 pb-3"><Detail r={r} /></div>}
                  </li>
                );
              })}
            </ul>
            <Pagination page={page} size={sz} total={shownRows.length} onPage={setPage} onSize={(n) => setSize(String(n) as "25" | "50" | "100")} sizes={[25, 50, 100]} />
          </div>
        ) : (
          <div className="grid place-items-center gap-1 px-6 pt-2 pb-8 text-center">
            <EmptyArt kind={status === "all" ? "data" : "results"} />
            <b className="text-base font-semibold">{status === "all" ? "No data yet" : "No results found"}</b>
            <p className="max-w-sm text-sm text-muted-foreground">{status === "all" ? "AI calls will show up here as people use Waymate." : status === "failed" ? "No failed calls in this time range. Everything worked." : "No calls in this time range match the filter. Try another filter or a longer range."}</p>
            {status !== "all" && <button type="button" onClick={() => setStatus("all")} className="mt-3 rounded-lg border border-line px-3 py-1.5 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary">Show all calls</button>}
          </div>
        )}
      </section>
    </div>
  );
}

/** A table row that opens a details row under itself when clicked. */
function FragmentRow({ children, open, onToggle, detail }: { children: React.ReactNode; open: boolean; onToggle: () => void; detail: React.ReactNode }) {
  return (
    <>
      <tr onClick={onToggle} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(); } }} tabIndex={0} className={cn("cursor-pointer border-t border-line align-middle transition-colors hover:bg-surface-2/50", open && "bg-surface-2/30")} aria-expanded={open}>{children}</tr>
      {open && <tr className="bg-surface-2/30"><td colSpan={9} className="px-0 pt-1 pb-0">{detail}</td></tr>}
    </>
  );
}
