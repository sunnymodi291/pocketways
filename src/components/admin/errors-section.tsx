"use client";

import { Bug, Check, ChevronDown, CircleCheck, Code, FlaskConical, History, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ColumnChart } from "@/components/charts";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyState } from "./ui";

interface Row { id: number; fp: string; source: string; message: string; stack: string; path: string; first: number; last: number; count: number; resolved: boolean }
const when = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
interface Day { fp: string; day: string; n: number }
const ist = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(t);
const shortDay = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const LABEL: Record<string, string> = { api: "API", server: "Server page", cron: "Daily job", email: "Email", travelpayouts: "Travelpayouts", browser: "Visitor's browser" };

/**
 * The per-day counts, as one number for each of the last `n` days, for one error (by fp) or all of them. Errors saved
 * before daily counts existed have none; when such an error first and last happened on the same day, all of its hits
 * belong to that day, so it is counted there.
 */
function makeSeries(rows: Row[], daily: Day[]) {
  const have = new Set(daily.map((d) => d.fp));
  const all: Day[] = [...daily, ...rows.filter((r) => !have.has(r.fp) && ist(r.first * 1000) === ist(r.last * 1000)).map((r) => ({ fp: r.fp, day: ist(r.last * 1000), n: r.count }))];
  return (n: number, fp?: string) =>
    Array.from({ length: n }, (_, i) => {
      const day = ist(Date.now() - (n - 1 - i) * 86_400_000);
      return { day, label: shortDay(day), n: all.filter((x) => x.day === day && (!fp || x.fp === fp)).reduce((a, x) => a + x.n, 0) };
    });
}

const Tile = ({ label, value, tone, note }: { label: string; value: number | string; tone?: string; note?: string }) => (
  <div className="rounded-xl border border-line bg-surface p-3.5">
    <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
    <b className={cn("mt-1 block text-2xl leading-none font-semibold tabular-nums", tone)}>{value}</b>
    {note && <span className="mt-1.5 block text-xs text-muted-foreground">{note}</span>}
  </div>
);

type Pt = { day: string; label: string; n: number };

/** The two extra views of an error as tabs under the card: day-by-day history and the trace. Click a tab again to close it. */
function ErrorMore({ stack, mine, has, days }: { stack: string; mine: Pt[]; has: boolean; days: Pt[] }) {
  const [tab, setTab] = useState<"history" | "trace" | null>(null);
  const tabs = [{ id: "history" as const, label: "History", icon: History }, ...(stack ? [{ id: "trace" as const, label: "Trace", icon: Code }] : [])];
  return (
    <div className="border-t border-line bg-surface-2/30">
      <div className="flex gap-1 px-3 py-2" role="tablist" aria-label="More about this error">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(tab === t.id ? null : t.id)}
            className={cn("inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors", tab === t.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-surface-2 hover:text-foreground")}>
            <t.icon className="size-3.5" /> {t.label}
            <ChevronDown className={cn("size-3 opacity-60 transition-transform", tab === t.id && "rotate-180")} />
          </button>
        ))}
      </div>
      {tab === "history" && (
        <div className="px-4 pb-4">
          {has && <ColumnChart tone="text-bad" unit="times" height={80} data={mine.map((x) => ({ label: x.label, n: x.n }))} />}
          {has ? (
            <ul className="mt-3 grid gap-x-8 gap-y-1 text-xs sm:grid-cols-2">
              {days.map((x) => <li key={x.day} className="flex items-center justify-between gap-3 border-b border-line/60 py-1 text-muted-foreground"><span>{shortDay(x.day)}</span><b className="tabular-nums text-foreground">{x.n}×</b></li>)}
            </ul>
          ) : <p className="text-xs text-muted-foreground">Daily counts are kept from now on, so earlier hits only show in the total.</p>}
        </div>
      )}
      {tab === "trace" && (
        <div className="px-4 pb-4">
          <pre className="max-h-60 overflow-auto rounded-lg border border-line bg-background/60 p-3 text-[11px] leading-relaxed whitespace-pre-wrap break-words text-muted-foreground">{stack}</pre>
        </div>
      )}
    </div>
  );
}

/** Errors from the server, the daily job and visitors' browsers, one line per kind with a count. Like a small Sentry. */
export function ErrorsSection({ onChange }: { onChange?: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [daily, setDaily] = useState<Day[]>([]);
  const [show, setShow] = useState<"open" | "all">("open");
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sample, setSample] = useState(false);
  const load = () => fetch("/api/admin/errors").then((r) => (r.ok ? r.json() : { rows: [] })).then((j) => { setRows(j.rows); setDaily(j.daily ?? []); setSample(j.sample === true); }).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const send = async (init: RequestInit, done: string) => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/errors", { headers: { "Content-Type": "application/json" }, ...init });
      if (!r.ok) throw new Error();
      toast(done);
      await load();
      onChange?.();
    } catch { toast("That didn't work"); }
    setBusy(false);
    setAsk(false);
  };

  if (!rows) return <div className="space-y-3"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div><Skeleton className="h-48 rounded-xl" /></div>;
  if (!rows.length) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={CircleCheck} title="No errors recorded" text="Errors from the server, the daily job and visitors' browsers will show up here, grouped, with how often each happened." />{sample && <div className="pb-6 text-center"><Button variant="outline" size="sm" disabled={busy} onClick={() => send({ method: "POST" }, "Added sample errors")}><FlaskConical /> Add sample errors to try the page</Button></div>}</div>;

  const series = makeSeries(rows, daily);
  const open = rows.filter((r) => !r.resolved);
  const list = show === "open" ? open : rows;
  const days14 = series(14);
  const total14 = days14.reduce((a, x) => a + x.n, 0);
  const today = days14[days14.length - 1]?.n ?? 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Open" value={open.length} tone={open.length ? "text-bad" : "text-good"} note={open.length ? "kinds of error still happening" : "nothing needs a look"} />
        <Tile label="Today" value={today} tone={today ? "text-bad" : undefined} note={today === 1 ? "time it happened" : "times it happened"} />
        <Tile label="Last 14 days" value={total14} note="times, all errors together" />
        <Tile label="Fixed" value={rows.length - open.length} tone="text-good" note="marked fixed or quiet for 3 days" />
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3"><b className="text-sm">Errors per day</b><span className="text-xs text-muted-foreground">last 14 days, all kinds together</span></div>
        {total14 ? <ColumnChart tone="text-bad" unit="errors" height={120} data={days14.map((x) => ({ label: x.label, n: x.n }))} /> : (
          <p className="flex items-center justify-center gap-2 rounded-lg bg-good/5 py-8 text-sm text-muted-foreground"><CircleCheck className="size-4 text-good" /> No errors in the last 14 days.</p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-line p-0.5 text-sm font-medium" role="tablist" aria-label="Which errors">
          {(["open", "all"] as const).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={show === v} onClick={() => setShow(v)} className={cn("rounded-md px-3 py-1 transition-colors", show === v ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}>
              {v === "open" ? "Open" : "All"} <span className="ml-1 text-xs tabular-nums opacity-70">{v === "open" ? open.length : rows.length}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {sample && <Button variant="ghost" size="sm" disabled={busy} onClick={() => send({ method: "POST" }, "Added sample errors")}><FlaskConical /> Add sample errors</Button>}
          {open.length > 0 && <Button variant="outline" size="sm" disabled={busy} onClick={() => send({ method: "PATCH", body: JSON.stringify({ all: true }) }, "Marked everything fixed")}><Check /> Mark all fixed</Button>}
          <Button variant="outline" size="sm" className="border-bad/50 text-bad hover:bg-bad/10 hover:text-bad" onClick={() => setAsk(true)}><Trash2 /> Delete all</Button>
        </div>
      </div>

      {!list.length ? <div className="rounded-xl border border-line bg-surface"><EmptyState icon={CircleCheck} title="Nothing open" text="Errors that stop happening are marked fixed by themselves, and come back here if they return." /></div> : (
        <ul className="space-y-3">
          {list.map((r) => {
            const mine = series(14, r.fp);
            const has = series(30, r.fp).some((x) => x.n > 0);
            return (
              <li key={r.id} className={cn("overflow-hidden rounded-xl border border-line border-l-4 bg-surface", r.resolved ? "border-l-good/60" : "border-l-bad")}>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-3 p-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex items-start gap-2 text-sm font-semibold break-words"><Bug className={cn("mt-0.5 size-4 shrink-0", r.resolved ? "text-good" : "text-bad")} />{r.message.replace(/^BrowserError: /, "")}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="rounded-md bg-surface-2 px-1.5 py-0.5 font-medium text-foreground">{LABEL[r.source] ?? r.source}</span>
                      {r.path && <code className="rounded bg-surface-2/70 px-1.5 py-0.5 break-all">{r.path}</code>}
                      <span>last {when(r.last)}</span>
                      <span aria-hidden>·</span>
                      <span>first {when(r.first)}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="hidden w-44 sm:block"><p className="mb-0.5 text-[10px] tracking-wide text-muted-foreground uppercase">Last 14 days</p><ColumnChart bare tone={r.resolved ? "text-good" : "text-bad"} unit="times" height={52} data={mine.map((x) => ({ label: x.label, n: x.n }))} /></div>
                    <div className="text-center"><b className="block text-xl leading-none tabular-nums">{r.count}</b><span className="text-[10px] tracking-wide text-muted-foreground uppercase">{r.count === 1 ? "time" : "times"}</span></div>
                    <Button variant={r.resolved ? "outline" : "default"} size="sm" disabled={busy} onClick={() => send({ method: "PATCH", body: JSON.stringify({ id: r.id, resolved: !r.resolved }) }, r.resolved ? "Reopened" : "Marked fixed")}>{r.resolved ? <><RotateCcw /> Reopen</> : <><Check /> Fixed</>}</Button>
                  </div>
                </div>
                <ErrorMore stack={r.stack} mine={mine} has={has} days={series(30, r.fp).filter((x) => x.n > 0).reverse()} />
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-center text-xs text-muted-foreground">An error that doesn&apos;t happen again for 3 days is marked fixed by itself, and reopens if it comes back.</p>
      <ConfirmDialog open={ask} busy={busy} title="Delete the whole error list?" text="This permanently deletes every recorded error, fixed or not. It cannot be undone, and the deletion is noted in the audit log." confirmLabel="Delete errors" onConfirm={() => send({ method: "DELETE" }, "Deleted the error list")} onCancel={() => setAsk(false)} />
    </div>
  );
}
