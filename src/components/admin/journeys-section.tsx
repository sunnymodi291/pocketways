"use client";

import { AlertTriangle, ArrowRight, ChevronDown, Eye, Lightbulb, MousePointerClick, ThumbsUp, Trash2, UserRound, X } from "lucide-react";
import { warm } from "./prefetch";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Journey } from "@/lib/journey";
import { DEVICE_NAME } from "@/lib/source";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Dropdown } from "@/components/kit";
import { LEGAL } from "@/lib/legal-config";
import { ConfirmDialog, EmptyState, Segmented } from "./ui";

type Who = { id: string; name: string; email: string };
type VisitRow = { id: string; at: number; device: string; views: number; clicks: number; user: Who | null };
type Detail = { locked?: boolean; user: Who | null; items: Journey["sessions"][number]["items"] };
type Person = Who & { visits: number; views: number; clicks: number; last: number };
type Resp = Omit<Journey, "sessions"> & { days: number; device: string; user: string; capped: boolean; uniques: number; returning: number; stored: { events: number; funnels: number }; sessions: VisitRow[]; people: Person[]; signedIn: number };
type Period = "7" | "30";
type Dev = "" | "mobile" | "tablet" | "desktop";
type Tab = "go" | "click" | "visits" | "people";

const pct = (v: number) => (v === 0 ? "0%" : v >= 10 ? `${Math.round(v)}%` : `${v.toFixed(1)}%`);
const page = (p: string) => (p === "/" ? "Home page" : p);
const ago = (at: number) => { const s = Math.max(0, Math.floor(Date.now() / 1000) - at); return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`; };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const cache = new Map<string, Resp>();

/**
 * How people actually use the site, worked out for you. Nothing to set up: every page opened and every click is
 * recorded (the page, the name of the button, never anything typed) and this page turns it into what to fix.
 */
export function JourneysSection() {
  const [period, setPeriod] = useState<Period>("30");
  const [device, setDevice] = useState<Dev>("");
  const [tab, setTab] = useState<Tab>("go");
  const [user, setUser] = useState("");
  const key = `${period}:${device}:${user}`;
  const [d, setD] = useState<Resp | null | false>(() => cache.get(key) ?? null);
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState(false);
  const [keep, setKeep] = useState("0");
  const [alsoFunnels, setAlsoFunnels] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [shown, setShown] = useState<Record<string, Who>>({}); // people whose real name and email were asked for
  // a reason is needed before anyone is shown: it is written to the audit log with the reveal
  const [reasonFor, setReasonFor] = useState<((reason: string) => void) | null>(null);
  const [reason, setReason] = useState("");
  const ask = (go: (reason: string) => void) => { setReason(""); setReasonFor(() => go); };
  const [erase, setErase] = useState<string | null>(null);
  const [erasing, setErasing] = useState(false);
  const wipe = async () => {
    if (!erase) return;
    setErasing(true);
    try {
      const r = await fetch(`/api/admin/journeys/person?id=${encodeURIComponent(erase)}`, { method: "DELETE" });
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { events: number };
      cache.clear(); setUser(""); setErase(null); setNonce((n) => n + 1);
      toast(`Erased ${j.events} recorded pages and clicks for that person`);
    } catch { toast("Couldn't erase that person. Try again"); }
    finally { setErasing(false); }
  };
  const reveal = async (id: string, why: string) => {
    try {
      const r = await fetch(`/api/admin/journeys/person?id=${encodeURIComponent(id)}&reason=${encodeURIComponent(why)}`);
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "");
      const w = (await r.json()) as Who;
      setShown((x) => ({ ...x, [id]: w }));
    } catch (e) { toast((e as Error).message || "Couldn't show that person. You may have reached the limit for now"); }
  };

  useEffect(() => {
    let live = true;
    const hit = nonce ? undefined : cache.get(key);
    if (hit) setD(hit);
    fetch(`/api/admin/journeys?days=${period}&device=${device}&user=${encodeURIComponent(user)}`)
      .then(async (r): Promise<Resp | false> => { if (r.ok) return (await r.json()) as Resp; if (live) setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? ""); return false; })
      .then((j) => { if (j) cache.set(key, j); if (live) setD(j); })
      .catch(() => live && setD(false));
    return () => { live = false; };
  }, [key, period, device, user, nonce]);

  // the other screens and periods load quietly, so switching to them is instant
  useEffect(() => (d ? warm([...["", "mobile", "tablet", "desktop"].map((dev) => ({ dev, p: period as string })), ...(["7", "30"] as const).filter((p) => p !== period).map((p) => ({ dev: device as string, p: p as string }))].map(({ dev, p }) => ({ key: `${p}:${dev}:${user}`, url: `/api/admin/journeys?days=${p}&device=${dev}&user=${encodeURIComponent(user)}` })), cache as Map<string, unknown>) : undefined), [d, period, device, user]);

  const clear = async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/journeys?keep=${keep}${alsoFunnels ? "&funnels=1" : ""}`, { method: "DELETE" });
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { events: number; links: number; steps: number };
      cache.clear();
      setUser("");
      setNonce((n) => n + 1);
      setAsking(false);
      toast(`Cleared ${j.events} recorded pages and clicks${alsoFunnels ? ` and ${j.steps} funnel steps` : ""}`);
    } catch { toast("Couldn't clear the journeys. Try again"); }
    finally { setBusy(false); }
  };

  const bar = (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }]} />
      <Segmented<Dev> label="Screen" value={device} onChange={setDevice} options={[{ value: "", label: "All screens" }, { value: "mobile", label: "Mobile" }, { value: "tablet", label: "Tablet" }, { value: "desktop", label: "Desktop" }]} />
    </div>
  );

  if (d === null) return <div className="space-y-4">{bar}<div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div><Skeleton className="h-64 rounded-xl" /></div>;
  if (d === false) return <div className="space-y-4">{bar}<div className="rounded-xl border border-line bg-surface"><EmptyState icon={MousePointerClick} title="Couldn't load the journeys" text={err || "Check that the database is connected, then reload."} /></div></div>;
  const them = user ? d.people.find((p) => p.id === user) : null;
  if (d.visits === 0 && !user) return <div className="space-y-4">{bar}<div className="rounded-xl border border-line bg-surface"><EmptyState icon={MousePointerClick} title="Nothing recorded yet" text="Pages and clicks are recorded automatically as people use the site (with Do Not Track off). Open the site in a private window, click around, and this fills in within a minute." /></div></div>;

  return (
    <div className="space-y-4">
      {bar}

      {user && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm">
          <UserRound className="size-4 text-primary" /> Showing only <b>{them ? (shown[them.id]?.name || shown[them.id]?.email || them.name || them.email) : "one person"}</b>{them ? <button type="button" onClick={() => setErase(them.id)} className="rounded-lg border border-line px-2 py-0.5 text-xs hover:border-bad/60 hover:text-bad">Erase</button> : null}{them && !shown[them.id] ? <button type="button" onClick={() => ask((why) => reveal(them.id, why))} className="rounded-lg border border-line px-2 py-0.5 text-xs hover:border-primary/60 hover:text-primary">Reveal</button> : null}
          <button type="button" onClick={() => setUser("")} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-primary/15"><X className="size-3.5" /> Show everyone</button>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Visits" value={String(d.visits)} sub={d.signedIn ? `${d.signedIn} while signed in` : "none while signed in yet"} />
        <Tile label="Unique visitors" value={d.uniques ? String(d.uniques) : "-"} sub={d.uniques ? `${d.returning} came back` : "counted for people who allowed it"} />
        <Tile label="Pages per visit" value={d.pagesPerVisit.toFixed(1)} sub="how far people go" />
        <Tile label="Left straight away" value={pct(d.bounce)} sub="one page, no clicks" bad={d.bounce >= 40} />
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <header className="flex items-center gap-2 border-b border-line px-4 py-3"><Lightbulb className="size-4 text-primary" /><b className="text-sm">What to look at</b></header>
        {d.insights.length ? (
          <ul className="divide-y divide-line">
            {d.insights.map((x, i) => (
              <li key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
                {x.tone === "warn" ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" /> : x.tone === "good" ? <ThumbsUp className="mt-0.5 size-4 shrink-0 text-good" /> : <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" />}
                <span>{x.text}</span>
              </li>
            ))}
          </ul>
        ) : <p className="px-4 py-6 text-sm text-muted-foreground">Not enough visits yet to say anything useful. This fills in as more people use the site.</p>}
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <header className="border-b border-line px-4 py-3">
          <Segmented<Tab> label="View" value={tab} onChange={setTab} options={[{ value: "go", label: "Where they go" }, { value: "click", label: "What they click" }, { value: "visits", label: "Single visits" }, { value: "people", label: "People" }]} />
        </header>

        {tab === "go" && (
          <div>
            <h4 className="px-4 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Most common moves</h4>
            {d.flows.length ? (
              <ul className="divide-y divide-line">
                {d.flows.map((f, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="flex min-w-0 flex-1 basis-60 items-center gap-2"><b className="truncate font-medium">{page(f.from)}</b><ArrowRight className="size-4 shrink-0 text-muted-foreground" /><b className="truncate font-medium">{page(f.to)}</b></span>
                    <span className="tabular-nums"><b>{f.n}</b> <span className="text-xs text-muted-foreground">{pct(f.share)} of moves from here</span></span>
                  </li>
                ))}
              </ul>
            ) : <p className="px-4 py-5 text-sm text-muted-foreground">Nobody has moved between pages yet. Most of the app lives on one page, so clicks tell you more: see "What they click".</p>}

            <h4 className="px-4 pt-5 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Pages</h4>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead><tr className="border-y border-line text-left text-[11px] tracking-wide text-muted-foreground uppercase"><th className="px-4 py-2 font-semibold">Page</th><th className="px-2 py-2 text-right font-semibold">Views</th><th className="px-2 py-2 text-right font-semibold">Start here</th><th className="px-4 py-2 text-right font-semibold">Leave here</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {d.pages.map((p) => (
                    <tr key={p.path}>
                      <td className="max-w-[220px] px-4 py-2.5"><b className="block truncate font-medium">{page(p.path)}</b></td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{p.views}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{p.entries}</td>
                      <td className="px-4 py-2.5 text-right"><span className={cn("inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums", p.exitRate >= 50 && p.visits >= 5 ? "bg-bad/10 text-bad" : "bg-surface-2 text-muted-foreground")}>{pct(p.exitRate)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "click" && (
          <div>
            <h4 className="px-4 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Most clicked</h4>
            {d.clicks.length ? (
              <ul className="divide-y divide-line">
                {d.clicks.map((c, i) => (
                  <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <span className="w-6 shrink-0 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1"><b className="block truncate font-medium">{c.label}</b><span className="text-xs text-muted-foreground">on {page(c.path)}</span></span>
                    <span className="shrink-0 text-right tabular-nums"><b>{c.n}</b> <span className="text-xs text-muted-foreground">from {c.visits} {c.visits === 1 ? "visit" : "visits"}</span></span>
                  </li>
                ))}
              </ul>
            ) : <p className="px-4 py-5 text-sm text-muted-foreground">No clicks recorded yet.</p>}

            <div className="mt-4 grid border-t border-line md:grid-cols-2 md:divide-x md:divide-line">
              <Problem title="Clicked again and again" text="Three or more clicks within three seconds. Usually something looks broken or is slow." rows={d.rage} />
              <Problem title="Clicks that did nothing" text="Clicks on something that is not clickable. People expect it to work." rows={d.dead} />
            </div>
          </div>
        )}

        {tab === "visits" && <Visits rows={d.sessions} ask={ask} />}
        {tab === "people" && <People rows={d.people} shown={shown} onReveal={(id) => ask((why) => reveal(id, why))} onErase={setErase} onPick={(id) => { setUser(id); setTab("visits"); }} />}
      </section>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3">
        <span className="text-sm"><b className="tabular-nums">{d.stored.events.toLocaleString()}</b> recorded pages and clicks stored{d.stored.funnels ? <> · <b className="tabular-nums">{d.stored.funnels.toLocaleString()}</b> funnel steps</> : null}<span className="block text-xs text-muted-foreground">Anything older than {LEGAL.visitRetentionDays} days is removed automatically. Clear sooner to free space.</span></span>
        <button type="button" disabled={!d.stored.events && !d.stored.funnels} onClick={() => setAsking(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-sm font-medium transition-colors hover:border-bad/60 hover:bg-bad/10 hover:text-bad disabled:opacity-40"><Trash2 className="size-4" /> Clear journeys</button>
      </section>
      <ConfirmDialog
        open={reasonFor !== null}
        title="Why do you need to see this?"
        text={<span className="block space-y-3"><span className="block">Personal details are hidden by default. Your reason is written to the audit log with this reveal.</span><input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: user reported a bug" maxLength={120} className="h-10 w-full rounded-xl border border-line bg-surface-2/60 px-3 text-sm outline-none focus:border-primary" /></span>}
        confirmLabel="Show"
        danger={false}
        onConfirm={() => { if (reason.trim().length < 5) return toast("Please write a short reason (at least 5 characters)"); const go = reasonFor; setReasonFor(null); go?.(reason.trim()); }}
        onCancel={() => setReasonFor(null)}
      />
      <ConfirmDialog
        open={erase !== null}
        busy={erasing}
        title="Erase everything recorded about this person?"
        text="This permanently deletes their visits, pages, clicks and funnel steps, and anything from the same device. It cannot be undone and is written to the audit log."
        confirmLabel="Erase"
        onConfirm={wipe}
        onCancel={() => setErase(null)}
      />
      <ConfirmDialog
        open={asking}
        busy={busy}
        title="Clear recorded journeys?"
        text={<span className="block space-y-3"><span className="block">This permanently deletes the recorded pages and clicks, and which account each visit belonged to. It cannot be undone. A line is added to the audit log.</span><span className="block"><Dropdown label="What to delete" value={keep} onChange={setKeep} options={[{ v: "0", label: "Everything" }, { v: "7", label: "Only older than 7 days" }, { v: "14", label: "Only older than 14 days" }]} triggerClassName="h-10 rounded-xl bg-surface-2/60 px-3 text-sm" /></span><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={alsoFunnels} onChange={(e) => setAlsoFunnels(e.target.checked)} /> Also clear the step data behind Custom funnels</label></span>}
        confirmLabel="Clear"
        onConfirm={clear}
        onCancel={() => setAsking(false)}
      />

      <p className="px-1 text-xs text-muted-foreground">Recorded automatically: the page (with ids removed), the name of the button or link, and the time. A visit is linked to a name and email only while that person is signed in; everyone else stays anonymous. Never what is typed, never the admin pages, nothing when the browser says Do Not Track.{d.capped ? " Showing the most recent part of a very busy period." : ""}</p>
    </div>
  );
}

function Tile({ label, value, sub, bad }: { label: string; value: string; sub: string; bad?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
      <b className={cn("mt-1.5 block text-3xl leading-none font-semibold tabular-nums", bad && "text-bad")}>{value}</b>
      <span className="mt-2 block text-xs text-muted-foreground">{sub}</span>
    </div>
  );
}

function Problem({ title, text, rows }: { title: string; text: string; rows: { label: string; path: string; n: number }[] }) {
  return (
    <div className="p-4">
      <b className="text-sm">{title}</b>
      <p className="mt-0.5 mb-2 text-xs text-muted-foreground">{text}</p>
      {rows.length ? (
        <ul className="space-y-1.5">
          {rows.map((r, i) => <li key={i} className="flex items-center justify-between gap-3 text-sm"><span className="min-w-0 truncate"><b className="font-medium">{r.label}</b> <span className="text-xs text-muted-foreground">on {page(r.path)}</span></span><b className="shrink-0 text-bad tabular-nums">{r.n}</b></li>)}
        </ul>
      ) : <p className="text-sm text-good">None found. Good.</p>}
    </div>
  );
}

/** One visit per row; open it to read the order of what the visitor did. */
/** Signed-in people seen in this period, newest first. Names and emails are hidden until you ask for them one by one. */
function People({ rows, shown, onReveal, onErase, onPick }: { rows: Person[]; shown: Record<string, Who>; onReveal: (id: string) => void; onErase: (id: string) => void; onPick: (id: string) => void }) {
  if (!rows.length) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">No signed-in visits yet. A visit is linked to an account only while the person is signed in. Visitors who are not signed in stay anonymous.</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {rows.map((p) => {
          const w = shown[p.id];
          return (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><UserRound className="size-4" /></span>
              <span className="min-w-0 flex-1"><b className="block truncate font-medium">{w ? w.name || w.email : p.name || p.email}</b><span className="block truncate text-xs text-muted-foreground">{w ? (w.name ? w.email + " · " : "") : p.name ? p.email + " · " : ""}last seen {ago(p.last)} · {p.visits} {p.visits === 1 ? "visit" : "visits"}, {p.views} pages, {p.clicks} clicks</span></span>
              {!w && <button type="button" onClick={() => onReveal(p.id)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs hover:border-primary/60 hover:text-primary"><Eye className="size-3.5" /> Reveal</button>}
              <button type="button" aria-label="Erase this person's journeys" title="Erase this person's journeys" onClick={() => onErase(p.id)} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-bad/10 hover:text-bad"><Trash2 className="size-3.5" /></button>
              <button type="button" onClick={() => onPick(p.id)} className="inline-flex h-8 shrink-0 items-center rounded-lg bg-primary/10 px-2.5 text-xs font-medium text-primary hover:bg-primary/15">Activity</button>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">Details are hidden until you press Reveal and give a reason. Each reveal is written to the audit log with the reason, limited per hour, and unusual volume emails the admins.</p>
    </>
  );
}

/** Visits as a short list. A visit's timeline is only fetched when you open it, and opening a signed-in visit is audited. */
function Visits({ rows, ask }: { rows: VisitRow[]; ask: (go: (reason: string) => void) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, Detail | "loading" | "error">>({});
  const load = async (id: string, why = "") => {
    setDetail((x) => ({ ...x, [id]: "loading" }));
    try {
      const r = await fetch(`/api/admin/journeys/visit?id=${id}${why ? `&reason=${encodeURIComponent(why)}` : ""}`);
      if (!r.ok) throw new Error();
      const j = (await r.json()) as Detail;
      setDetail((x) => ({ ...x, [id]: j }));
    } catch { setDetail((x) => ({ ...x, [id]: "error" })); }
  };
  const toggle = async (id: string) => {
    if (open === id) return setOpen(null);
    setOpen(id);
    const cur = detail[id];
    if (cur && cur !== "error") return;
    await load(id);
  };
  if (!rows.length) return <p className="px-4 py-10 text-center text-sm text-muted-foreground">No visits yet.</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {rows.map((v) => {
          const isOpen = open === v.id;
          const dt = detail[v.id];
          return (
            <li key={v.id}>
              <button type="button" onClick={() => toggle(v.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-surface-2/50">
                <span className="min-w-0 flex-1"><b className="block font-medium">{v.user ? <span className="text-primary">{v.user.name || v.user.email}</span> : <span className="text-muted-foreground">Anonymous</span>} · {ago(v.at)} · {DEVICE_NAME[v.device] ?? v.device}</b><span className="text-xs text-muted-foreground">{v.views} {v.views === 1 ? "page" : "pages"}, {v.clicks} {v.clicks === 1 ? "click" : "clicks"}</span></span>
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <div className="mx-4 mb-3 text-sm">
                  {dt === "loading" || !dt ? <Skeleton className="h-16 rounded-lg" /> : dt === "error" ? <p className="text-xs text-bad">Couldn&apos;t open this visit. You may have reached the limit for now.</p> : dt.locked ? (
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">This visit belongs to a signed-in user ({dt.user?.name || dt.user?.email}). A reason is needed to open it. <button type="button" onClick={() => ask((why) => load(v.id, why))} className="rounded-lg border border-line px-2 py-1 text-foreground hover:border-primary/60 hover:text-primary">Open with a reason</button></p>
                  ) : (
                    <>
                      {dt.user && <p className="mb-2 text-xs text-muted-foreground">Signed in as <b className="text-foreground">{dt.user.name || dt.user.email}</b>{dt.user.name ? ` (${dt.user.email})` : ""}. This view was written to the audit log.</p>}
                      <ol className="space-y-1 border-l-2 border-line pl-4">
                        {dt.items.map((it, i) => (
                          <li key={i} className="flex items-baseline gap-2">
                            <span className="w-10 shrink-0 text-xs text-muted-foreground tabular-nums">{mmss(it.secs)}</span>
                            {it.k === "v" ? <span><b className="font-medium">Opened</b> {page(it.path)}</span>
                              : it.k === "c" ? <span>Clicked <b className="font-medium">{it.label ?? "(unnamed)"}</b> <span className="text-xs text-muted-foreground">on {page(it.path)}</span></span>
                              : <span className="text-bad">Clicked <b className="font-medium">{it.label ?? "something"}</b>, which does nothing</span>}
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">Shows the 20 most recent visits. A visit opens one at a time.</p>
    </>
  );
}
