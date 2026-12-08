"use client";

import { ArrowDownRight, ArrowUpRight, Bookmark, Check, Download, ExternalLink, Mail, Minus, MousePointerClick, Sparkles, UserPlus, Users, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { BarList, ColumnChart, TrendChart } from "@/components/charts";
import { destOf, originOf } from "@/lib/engine";
import { sourceName, STEP_LABEL } from "@/lib/source";
import { cn } from "@/lib/utils";
import { EmptyState, Segmented } from "./ui";

type Period = "7" | "30" | "90";
/** The page a click came from, in plain words. */
const pageName = (p: string) => (p === "/" ? "Home page" : p.startsWith("/guides/") ? "Guide: " + (destOf(p.split("/")[2])?.name ?? p.split("/")[2]) : p);

/** A spreadsheet of what is on screen, for a monthly report. Opens in Excel or Google Sheets. */
function exportCsv(d: Data) {
  const q = (v: string | number) => '"' + String(v).replace(/"/g, '""') + '"';
  const rows: (string | number)[][] = [
    ["Pocketways analytics", "last " + d.days + " days"], [],
    ["Summary", "This period", "Before"],
    ["New people", d.users.now, d.users.prev], ["Things made", d.made.now, d.made.prev], ["Booking clicks", d.clicks.now, d.clicks.prev], ["Active makers", d.active, ""], [],
    ["Made", "This period", "Before", "All time"], ...d.made.kinds.map((k) => [k.kind, k.now, k.prev, k.all]), [],
    ["Day", "Sign-ups", "Made", "Booking clicks"], ...d.users.series.map((u, i) => [u.day, u.n, d.made.series[i]?.n ?? 0, d.clicks.series[i]?.n ?? 0]), [],
    ["Popular place", "Count"], ...d.places.map((x) => [destOf(x.id)?.name ?? x.id, x.n]), [],
    ["Home city", "Count"], ...d.homes.map((x) => [originOf(x.id)?.name ?? x.id, x.n]), [],
    ["Source", "Visited", "Opened a trip", "Saw a live fare", "Clicked Book"], ...d.funnel2.sources.map((x) => [sourceName(x.source), x.visit, x.trip, x.fare, x.book]), [],
    ["Clicks came from", "Count"], ...d.clicks.sources.map((x) => [pageName(x.id), x.n]), [],
    ["Emails today", d.email.today.sent, "of", d.email.limit],
  ];
  const blob = new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "pocketways-analytics-" + d.days + "d-" + new Date().toISOString().slice(0, 10) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

interface Kind { kind: string; now: number; prev: number; all: number }
interface Data {
  days: number;
  users: { total: number; now: number; prev: number; series: { day: string; n: number }[] };
  made: { now: number; prev: number; series: { day: string; n: number }[]; kinds: Kind[] };
  active: number;
  funnel: { signedUp: number; saved: number; made: number };
  savedTrips: number;
  weekday: number[];
  places: { id: string; n: number }[];
  homes: { id: string; n: number }[];
  clicks: { now: number; prev: number; all: number; series: { day: string; n: number }[]; top: { id: string; n: number }[]; sources: { id: string; n: number }[]; recent: { at: number; dest: string; origin: string; price: number | null; mock: boolean; month: number | null }[] };
  funnel2: { totals: Record<"visit" | "trip" | "fare" | "book", number>; sources: { source: string; visit: number; trip: number; fare: number; book: number }[] };
  revenue: { status: "unconfigured" } | { status: "error"; message: string } | { status: "ok"; balances: { currency: string; amount: number }[]; inr: number | null; usdInr: number | null; raw: string };
  email: { day: string; limit: number; today: { sent: number; failed: number; byKind: Record<string, number> }; history: { day: string; sent: number; failed: number }[] };
}

const EMAIL_KIND: Record<string, string> = { tripReminder: "Trip reminders", weatherAlert: "Weather heads-ups", fareAlert: "Fare alerts", pollResults: "Poll results", tripComment: "Trip comments", adminAlerts: "Admin alerts", editorNotices: "Editor notices", test: "Tests" };
const short = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = (n: number, cur: string | null) => {
  try { return new Intl.NumberFormat("en-IN", cur ? { style: "currency", currency: cur, maximumFractionDigits: 2 } : { maximumFractionDigits: 2 }).format(n); } catch { return `${cur ?? ""} ${n}`.trim(); }
};
const clickTime = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Short change text for a chart label: "+50%", "-20%", "new" or "same". */
const chg = (now: number, prev: number) => (now === prev ? "same" : prev === 0 ? "new" : `${now > prev ? "+" : "-"}${Math.abs(Math.round(((now - prev) / prev) * 100))}%`);

/** "Up 12%" or "Down 5%" against the period before. A start from nothing says "new". */
function Delta({ now, prev, days, className }: { now: number; prev: number; days: number; className?: string }) {
  const up = now > prev, down = now < prev;
  const text = !up && !down ? "no change" : prev === 0 ? "new" : `${Math.abs(Math.round(((now - prev) / prev) * 100))}%`;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium", up ? "text-good" : down ? "text-bad" : "text-muted-foreground", className)} title={`${prev} in the ${days} days before`}>
      <Icon className="size-3.5" />{text}<span className="ml-1 font-normal text-muted-foreground">vs previous {days} days</span>
    </span>
  );
}

function Tile({ icon: Icon, label, value, children }: { icon: React.ElementType; label: string; value: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
      </span>
      <b className="mt-2 block text-3xl leading-none font-semibold tabular-nums">{value}</b>
      <span className="mt-2 flex min-h-4 flex-wrap items-center text-xs text-muted-foreground">{children}</span>
    </div>
  );
}

function Card({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("h-full min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5", className)}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3"><b className="text-sm">{title}</b>{aside && <span className="text-xs text-muted-foreground">{aside}</span>}</div>
      {children}
    </section>
  );
}

/** A titled group of cards, so the page reads top to bottom: money, growth, activity, booking links, places, email. */
type Totals = Data["funnel2"]["totals"];
const STEP_KEYS = ["visit", "trip", "fare", "book"] as const;
const pct = (n: number, of: number) => (of > 0 ? Math.min(100, (n / of) * 100) : 0);
const fmtPct = (v: number) => (v === 0 ? "0%" : v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);

/**
 * A funnel the way product-analytics tools show it: numbered steps with the count that reached each one, the share that
 * made it from the step before, and who dropped off in between; then a breakdown by source with the same step-to-step
 * conversion for each. Text and numbers, not bars.
 */
function Funnel({ data, days }: { data: Data["funnel2"]; days: number }) {
  const t: Totals = data.totals;
  if (t.visit === 0) {
    return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={MousePointerClick} title="No visits counted yet" text="Visits are counted as people open the site. Open the site in a private window (with Do Not Track off) and this fills in within a minute." /></div>;
  }
  const overall = pct(t.book, t.visit);
  // the source with the best booking rate, among those with enough visits to mean something
  const best = [...data.sources].filter((x) => x.visit >= 3 && x.book > 0).sort((x, y) => pct(y.book, y.visit) - pct(x.book, x.visit))[0]?.source ?? null;
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <section className="rounded-xl border border-line bg-surface lg:col-span-2">
        <header className="border-b border-line px-4 py-3">
          <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Overall conversion</span>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <b className={cn("text-3xl leading-none font-semibold tabular-nums", overall > 0 ? "text-good" : "text-foreground")}>{fmtPct(overall)}</b>
            <span className="text-xs text-muted-foreground">{t.visit} {t.visit === 1 ? "visit" : "visits"} → {t.book} clicked Book · last {days} days</span>
          </div>
        </header>
        <ol className="px-4 py-3">
          {STEP_KEYS.map((k, i) => {
            const n = t[k];
            const prev = i ? t[STEP_KEYS[i - 1]] : null;
            const lost = prev === null ? 0 : Math.max(0, prev - n);
            return (
              <li key={k}>
                {prev !== null && (
                  <div className="my-1.5 ml-[13px] flex items-center gap-2 border-l-2 border-dashed border-line py-1.5 pl-5 text-xs">
                    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium", lost ? "bg-bad/10 text-bad" : "bg-surface-2 text-muted-foreground")}>
                      <ArrowDownRight className="size-3" /> {lost} dropped off{prev ? ` (${fmtPct(100 - pct(n, prev))})` : ""}
                    </span>
                    <span className="font-medium text-good tabular-nums">{fmtPct(pct(n, prev))} continued</span>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", k === "book" ? "bg-good/15 text-good" : "bg-primary/10 text-primary")}>{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <b className="block text-sm font-semibold">{STEP_LABEL[k]}</b>
                    <span className="text-xs text-muted-foreground">{i === 0 ? "Everyone who opened the site" : `${fmtPct(pct(n, t.visit))} of all visits`}</span>
                  </div>
                  <b className="text-2xl leading-none font-semibold tabular-nums">{n}</b>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="rounded-xl border border-line bg-surface lg:col-span-3">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h4 className="text-sm font-semibold">Breakdown by source</h4>
          <span className="text-xs text-muted-foreground">% = reached this step from the one before</span>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-[11px] tracking-wide text-muted-foreground uppercase">
                <th className="px-4 py-2 font-semibold">Source</th>
                <th className="px-2 py-2 text-right font-semibold">Visited</th>
                <th className="px-2 py-2 text-right font-semibold">Trip</th>
                <th className="px-2 py-2 text-right font-semibold">Live fare</th>
                <th className="px-2 py-2 text-right font-semibold">Book</th>
                <th className="px-4 py-2 text-right font-semibold">Overall</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.sources.map((x) => {
                const cells = [
                  { n: x.trip, v: pct(x.trip, x.visit) },
                  { n: x.fare, v: pct(x.fare, x.trip) },
                  { n: x.book, v: pct(x.book, x.fare) },
                ];
                const all = pct(x.book, x.visit);
                return (
                  <tr key={x.source} className="align-top">
                    <td className="max-w-[160px] px-4 py-2.5"><b className="block truncate font-medium">{sourceName(x.source)}</b>{x.source === best && <span className="text-[10px] font-semibold tracking-wide text-good uppercase">Best converting</span>}</td>
                    <td className="px-2 py-2.5 text-right"><b className="tabular-nums">{x.visit}</b></td>
                    {cells.map((c, i) => (
                      <td key={i} className="px-2 py-2.5 text-right"><b className="block tabular-nums">{fmtPct(c.v)}</b><span className="text-[11px] text-muted-foreground tabular-nums">{c.n}</span></td>
                    ))}
                    <td className="px-4 py-2.5 text-right"><span className={cn("inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", all > 0 ? "bg-good/10 text-good" : "bg-surface-2 text-muted-foreground")}>{fmtPct(all)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-3 text-xs text-muted-foreground">Overall is visits that ended in a click on Book. Tag a link you share with <code className="rounded bg-surface-2 px-1">?utm_source=name</code> to see it as its own row.</p>
      </section>
    </div>
  );
}

/** The download button: the same height and corners as the period switch beside it, and it says "Downloaded" for a moment so a click never feels ignored. */
function CsvButton({ onClick }: { onClick: () => void }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => { onClick(); setDone(true); setTimeout(() => setDone(false), 1800); }}
      className={cn("group inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium whitespace-nowrap transition-all duration-200 active:scale-[0.97]",
        done ? "border-good/50 bg-good/10 text-good" : "border-line bg-surface-2/60 text-foreground hover:border-primary/60 hover:bg-primary/10 hover:text-primary")}>
      {done ? <Check className="size-4" /> : <Download className="size-4 text-primary transition-transform duration-200 group-hover:translate-y-0.5" />}
      <span>{done ? "Downloaded" : "Download CSV"}</span>
    </button>
  );
}

function Section({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="border-b border-line pb-2"><h2 className="text-sm font-semibold">{title}</h2>{text && <p className="mt-0.5 text-xs text-muted-foreground">{text}</p>}</div>
      {children}
    </section>
  );
}

/** The last answer for each period, kept while the admin stays on the site, so reopening or flipping back shows at once and refreshes quietly. */
const seen = new Map<Period, Data>();

/** Admins: how the product is used over the last 7, 30 or 90 days, with the change against the period before. */
export function AnalyticsSection() {
  const [period, setPeriod] = useState<Period>("30");
  const [d, setD] = useState<Data | null | false>(() => seen.get("30") ?? null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [logMore, setLogMore] = useState(false); // the click log shows a few lines until asked for more
  useEffect(() => {
    let live = true;
    const cached = seen.get(period);
    if (cached) setD(cached);
    setBusy(!cached); // with an earlier answer on screen there is nothing to wait for, so no dimming
    fetch(`/api/admin/analytics?days=${period}`).then(async (r) => { if (r.ok) return r.json(); setErr(((await r.json().catch(() => ({}))).error as string) ?? ""); return false; }).then((j) => { if (j) seen.set(period, j); if (live) setD(j); }).catch(() => live && setD(false)).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [period]);

  const head = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Compared with the {period} days before.</p>
      <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
    </div>
  );

  if (d === null) return <div className="space-y-4">{head}<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}</div></div>;
  if (d === false) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={Mail} title="Couldn't load the numbers" text={err || "Check that the database is connected, then reload."} /></div>;

  const n = d.days;
  const head2 = (
    <div className="flex flex-wrap items-center justify-between gap-3">
    <p className="text-sm text-muted-foreground">Compared with the {period} days before.</p>
    <div className="flex flex-wrap items-center gap-2">
      <CsvButton onClick={() => exportCsv(d)} />
      <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
    </div>
    </div>
  );
  const sent = d.email.today.sent;
  const pct = Math.min(100, Math.round((sent / d.email.limit) * 100));
  const hist = [...d.email.history].reverse();
  const f = d.funnel;
  const steps = [
    { label: "Signed up", n: f.signedUp, note: "everyone with an account" },
    { label: "Saved a trip", n: f.saved, note: "kept at least one trip" },
    { label: "Made something", n: f.made, note: "a link, sheet, poll, reminder or booking" },
  ];
  const busiest = d.weekday.some(Boolean) ? WEEK[d.weekday.indexOf(Math.max(...d.weekday))] : null;
  const withTotal = d.made.kinds.filter((k) => k.now || k.prev || k.all);

  return (
    <div className={cn("space-y-8 transition-opacity", busy && "opacity-60")} aria-busy={busy}>
      {head2}

      <section className="min-w-0 rounded-2xl border border-primary/40 bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <b className="flex items-center gap-2 text-sm"><Wallet className="size-4 text-primary" /> Revenue</b>
          <a href="https://app.travelpayouts.com/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">Travelpayouts reports <ExternalLink className="size-3" /></a>
        </div>
        {d.revenue.status === "ok" && (d.revenue.balances?.length ?? 0) > 0 ? (() => {
          const bal = d.revenue.balances.filter((x) => x.currency !== "RUB" || x.amount > 0); // rouble only if there is something in it
          const earned = d.revenue.balances.some((x) => x.amount > 0);
          const rev = d.revenue;
          return (
            <>
              <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)] sm:items-stretch">
                <div className={cn("rounded-xl border p-4", earned ? "border-good/40 bg-good/10" : "border-line bg-surface-2/40")}>
                  <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Earned, in rupees</span>
                  <b className={cn("mt-1 block text-3xl leading-tight font-semibold tabular-nums break-all sm:text-4xl", earned ? "text-good" : "text-foreground")}>{typeof rev.inr === "number" ? money(rev.inr, "INR") : earned ? "–" : money(0, "INR")}</b>
                  <span className="mt-2 block text-xs text-muted-foreground">{typeof rev.inr !== "number" && earned ? "Today's exchange rate could not be fetched." : rev.usdInr ? `At today's rate, about ₹${rev.usdInr.toFixed(2)} to the US dollar.` : "Nothing earned yet."}</span>
                </div>
                <ul className={cn("grid gap-2", bal.length > 2 ? "grid-cols-3" : "grid-cols-2")}>
                  {bal.map((x) => (
                    <li key={x.currency} className={cn("min-w-0 rounded-xl border p-3", x.amount > 0 ? "border-good/40 bg-good/10" : "border-line bg-surface-2/40")}>
                      <span className="block text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{x.currency}</span>
                      <b className={cn("mt-0.5 block truncate text-lg tabular-nums", x.amount > 0 ? "text-good" : "text-muted-foreground")}>{money(x.amount, x.currency)}</b>
                      <span className="text-[11px] text-muted-foreground">as held</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{earned ? "Money is waiting in your Travelpayouts account." : d.clicks.all > 0 ? "None of the clicks have turned into confirmed bookings so far." : "No booking links have been clicked yet."} Partners are paid after a booking is confirmed, which can take weeks, so this runs behind the clicks. Clicks are not sales.</p>
            </>
          );
        })() : d.revenue.status === "ok" ? (
          <p className="mt-3 text-sm text-muted-foreground">Connected, but Travelpayouts did not send a balance. Their reports show the full picture.</p>
        ) : d.revenue.status === "error" ? (
          <p className="mt-3 flex items-start gap-2 text-sm text-bad"><Wallet className="mt-0.5 size-4 shrink-0" /> {d.revenue.message}.</p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Not connected. Add <code className="rounded bg-surface-2 px-1">TRAVELPAYOUTS_TOKEN</code> (the same token used for live fares) to the server&apos;s environment and your earnings show here.</p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-4">
        <Tile icon={UserPlus} label="New people" value={d.users.now}><Delta now={d.users.now} prev={d.users.prev} days={n} /></Tile>
        <Tile icon={Sparkles} label="Things made" value={d.made.now}><Delta now={d.made.now} prev={d.made.prev} days={n} /></Tile>
        <Tile icon={MousePointerClick} label="Booking clicks" value={d.clicks.now}><Delta now={d.clicks.now} prev={d.clicks.prev} days={n} /></Tile>
        <Tile icon={Users} label="Active makers" value={d.active}>people who made something · {d.savedTrips} {d.savedTrips === 1 ? "trip" : "trips"} saved in all</Tile>
      </div>

      <Section title="Growth" text={`Day by day over the last ${n} days.`}>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="New sign-ups" aside={`last ${n} days`}><TrendChart data={d.users.series.map((s) => ({ label: short(s.day), n: s.n }))} unit="sign-ups" /></Card>
          <Card title="Things made per day" aside="links, sheets, polls, reminders, bookings"><TrendChart tone="text-good" data={d.made.series.map((s) => ({ label: short(s.day), n: s.n }))} unit="made" /></Card>
        </div>
      </Section>

      <Section title="What people do" text="How far sign-ups get, and what they make.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="From sign-up to real use" aside="all time">
            <BarList rows={steps.map((s) => ({ name: s.label, value: s.n }))} fills={["fill-primary", "fill-blue", "fill-good"]} note={(r) => `${r.value} · ${f.signedUp ? Math.round((r.value / f.signedUp) * 100) : 0}%`} />
            <p className="mt-2 text-xs text-muted-foreground">Percent of everyone with an account. Saved a trip: kept at least one. Made something: a link, sheet, poll, reminder or booking.</p>
          </Card>
          <Card title="What people made" aside={`last ${n} days · change · all time`}>
            {withTotal.length ? <BarList tone="text-good" unit="made" rows={withTotal.map((k) => ({ name: k.kind, value: k.now }))} note={(r, i) => `${r.value} · ${chg(withTotal[i].now, withTotal[i].prev)}`} /> : <p className="py-6 text-center text-sm text-muted-foreground">Nothing yet.</p>}
            <p className="mt-2 text-xs text-muted-foreground">Change is against the {n} days before. All time: {withTotal.map((k) => `${k.all} ${k.kind.toLowerCase()}`).join(" · ")}.</p>
          </Card>
        </div>
      </Section>

      <Section title="Where visitors come from" text="A funnel: how many visits reached each step, and where they dropped off. Each step is counted once per visit, from the day this was switched on.">
        <Funnel data={d.funnel2} days={n} />
      </Section>

      <Section title="Booking links" text='Clicks on "Book this fare". Earnings only count once a booking is confirmed.'>
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-2">
              <Card className="h-full" title="Booking link clicks" aside={`${d.clicks.all} all time`}>
                <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <b className="text-3xl font-semibold tabular-nums">{d.clicks.now}</b>
                  <span className="text-sm text-muted-foreground">clicks on "Book this fare" in {n} days</span>
                  <Delta now={d.clicks.now} prev={d.clicks.prev} days={n} />
                </div>
                <TrendChart tone="text-blue" unit="clicks" data={d.clicks.series.map((x) => ({ label: short(x.day), n: x.n }))} />
                {d.clicks.top.length > 0 && <div className="mt-3"><p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Most clicked places</p><BarList tone="text-blue" unit="clicks" rows={d.clicks.top.slice(0, 5).map((p) => ({ name: destOf(p.id)?.name ?? p.id, value: p.n }))} /></div>}
                {d.clicks.sources.length > 0 && <div className="mt-3"><p className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Where clicks came from</p><BarList tone="text-blue" unit="clicks" rows={d.clicks.sources.slice(0, 5).map((p) => ({ name: pageName(p.id), value: p.n }))} /></div>}
              </Card>
          </div>
          <div className="lg:col-span-3">
              <Card className="h-full" title="Click log" aside="newest first, no personal details">
                {!d.clicks.recent.length ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">No booking link has been clicked yet.</p>
                ) : (
                  <>
                    <ul className="divide-y divide-line text-sm">
                      {(logMore ? d.clicks.recent : d.clicks.recent.slice(0, 6)).map((c, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><MousePointerClick className="size-4" /></span>
                          <span className="min-w-0 flex-1"><b className="font-medium">{originOf(c.origin)?.name ?? c.origin} to {destOf(c.dest)?.name ?? c.dest}</b>
                            <span className="block text-xs text-muted-foreground">{c.month ? `${MONTH[c.month - 1]} fare` : "Fare"}{c.price !== null && ` · ₹${c.price.toLocaleString("en-IN")} return`}{c.mock && " · demo fare"}</span></span>
                          <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{clickTime(c.at)}</span>
                        </li>
                      ))}
                    </ul>
                    {d.clicks.recent.length > 6 && <button type="button" onClick={() => setLogMore((v) => !v)} className="mt-3 w-full rounded-lg border border-line py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground">{logMore ? "Show less" : `Show ${d.clicks.recent.length - 6} more`}</button>}
                  </>
                )}
              </Card>
          </div>
        </div>
      </Section>

      <Section title="Places and timing" text="Where people want to go, where they start, and when they are busiest.">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Card title="Popular places" aside={`in the last ${n} days`}>{d.places.length ? <BarList rows={d.places.map((p) => ({ name: destOf(p.id)?.name ?? p.id, value: p.n }))} /> : <p className="py-6 text-center text-sm text-muted-foreground">No trips shared or reminders set in this period.</p>}</Card>
          <Card title="Where people travel from" aside="home cities">
            {d.homes.length ? <BarList tone="text-blue" rows={d.homes.map((p) => ({ name: originOf(p.id)?.name ?? p.id, value: p.n }))} /> : <p className="py-6 text-center text-sm text-muted-foreground">Nothing in this period.</p>}
          </Card>
          <Card title="Busiest days of the week" aside={busiest ? `${busiest} is the busiest` : undefined}>
            <ColumnChart data={WEEK.map((w, i) => ({ label: w, n: d.weekday[i] }))} unit="made" height={112} />
          </Card>
        </div>
      </Section>

      <Section title="Email" text="What the app sent today against your daily cap.">
        <Card title="Emails against the daily cap" aside={`${sent} of ${d.email.limit} today`}>
          <div className="grid gap-5 md:grid-cols-2 md:items-center">
            <div>
              <div role="progressbar" aria-label="Emails sent today" aria-valuemin={0} aria-valuemax={d.email.limit} aria-valuenow={sent} className="h-3 overflow-hidden rounded-full bg-surface-2">
                <i className={cn("block h-full rounded-full", pct >= 100 ? "bg-bad" : pct >= 80 ? "bg-warn" : "bg-good")} style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{pct >= 100 ? "The cap is reached, so emails wait until tomorrow." : `${d.email.limit - sent} left today${d.email.today.failed ? ` · ${d.email.today.failed} failed` : ""}`}</p>
              {Object.keys(d.email.today.byKind).length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-1.5">
                  {Object.entries(d.email.today.byKind).map(([k, c]) => <li key={k} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs">{EMAIL_KIND[k] ?? k} <b>{c}</b></li>)}
                </ul>
              )}
            </div>
            {hist.length > 1 ? <ColumnChart data={hist.map((h) => ({ label: short(h.day), n: h.sent }))} tone="text-blue" unit="emails" /> : <p className="text-sm text-muted-foreground">The chart appears once there are two days of sending.</p>}
          </div>
        </Card>
      </Section>
    </div>
  );
}
