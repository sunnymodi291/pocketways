"use client";

import { ArrowLeft, Check, CalendarDays, Copy, Lock, LockOpen, MapPin, Receipt, Trash2, Backpack, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { trackStep } from "@/lib/track";
import { Skeleton } from "@/components/ui/skeleton";
import { destOf, MONTHS, originOf } from "@/lib/engine";
import { inviteText } from "@/lib/hub";
import type { HubView as Hub } from "@/lib/hub-server";
import { waUrl } from "@/lib/links";
import { voterId } from "@/lib/poll-client";
import { useAccount } from "@/lib/use-account";
import { cn } from "@/lib/utils";
import { WhatsAppIcon } from "./brand-icons";
import { GroupCosts, MyDetails, type Person } from "./hub-costs";
import { ConfirmDialog } from "./admin/ui";
import { Header } from "./header";
import { PackDrawer } from "./pack-drawer";
import { SplitDrawer } from "./split-drawer";
import { DestIcon } from "./kit";
import { SiteFooter } from "./site-footer";

const NAME_KEY = "tw-hub-name";
const day = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const range = (a: string, b: string) => (a === b ? day(a) : `${day(a)} to ${day(b)} ${b.slice(0, 4)}`);

/** "4 days, 3 nights" for a date range. */
const stay = (a: string, b: string) => { const n = Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1; return `${n} ${n === 1 ? "day" : "days"}, ${n - 1} ${n - 1 === 1 ? "night" : "nights"}`; };

/** Rows glide to their new place when the order changes, instead of jumping. Pass each row's ref from `flip(id)`. */
function useFlip() {
  const els = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    els.current.forEach((el, id) => {
      const top = el.offsetTop, was = tops.current.get(id);
      if (!calm && was !== undefined && was !== top) el.animate([{ transform: `translateY(${was - top}px)` }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      tops.current.set(id, top);
    });
  });
  return (id: string) => (el: HTMLElement | null) => { if (el) els.current.set(id, el); else { els.current.delete(id); tops.current.delete(id); } };
}

/** The shared page for a group trip: vote on where and when, the organiser locks the winners, then packing and costs. */
export function HubView({ id }: { id: string }) {
  const router = useRouter();
  const [hub, setHub] = useState<Hub | null | false>(null);
  const [dests, setDests] = useState<string[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const { isSignedIn, user } = useAccount();
  const [typed, setName] = useState("");
  // Signed in: the vote goes under the account name, nothing to type. Otherwise the name they typed.
  const acct = isSignedIn && user ? (user.name || user.email || "").split(/\s+/)[0] : "";
  const name = acct || typed;
  const [saving, setSaving] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const seq = useRef(0);
  const flip = useFlip();
  const firstSeen = useRef(new Map<string, number>()); // the server lists options by its own counts, so remember the order they first showed up in
  const seeded = useRef(false);
  const [origin, setOrigin] = useState("");
  const [myFrom, setMyFrom] = useState("");
  const [myBudget, setMyBudget] = useState(10000);

  const load = useCallback(async (first = false) => {
    try {
      const r = await fetch(`/api/hub/${id}?voter=${voterId()}`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const h = (await r.json()) as Hub;
      setHub(h);
      if (first && h.myVote) { setDests(h.myVote.dests); setDates(h.myVote.dates); setName(h.myVote.name); if (h.myVote.from) setMyFrom(h.myVote.from); if (h.myVote.budget) setMyBudget(h.myVote.budget); }
    } catch { setHub((p) => p || false); }
  }, [id]);
  useEffect(() => {
    setOrigin(location.origin);
    try { setName(localStorage.getItem(NAME_KEY) ?? ""); } catch { /* blocked */ }
    load(true);
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15_000);
    return () => clearInterval(t);
  }, [load]);

  // The same person can hold two votes (another phone, or before they signed in). Fold the ones with my name into mine.
  const folks = useMemo(() => {
    if (!hub) return [];
    // my own picks come from this page, not the server, so a tap shows at once
    const wasMe = hub.people.some((x) => x.me);
    const ours = { name: name || "You", dests, dates, me: true, from: myFrom || null, budget: myFrom ? myBudget : null };
    const base = wasMe ? hub.people.map((x) => (x.me ? { ...x, dests, dates } : x)) : dests.length || dates.length ? [...hub.people, ours] : hub.people;
    const me = base.find((x) => x.me);
    if (!me) return base;
    const key = me.name.trim().toLowerCase();
    const twins = base.filter((x) => !x.me && x.name.trim().toLowerCase() === key);
    if (!twins.length) return base;
    const merged = { ...me, dests: me.dests.length || seeded.current ? me.dests : [...new Set(twins.flatMap((x) => x.dests))], dates: me.dates.length || seeded.current ? me.dates : [...new Set(twins.flatMap((x) => x.dates))], from: me.from ?? twins.find((x) => x.from)?.from ?? null, budget: me.budget ?? twins.find((x) => x.budget)?.budget ?? null };
    return base.filter((x) => x === me || !twins.includes(x)).map((x) => (x === me ? merged : x));
  }, [hub, dests, dates, name, myFrom, myBudget]);
  // Show what the picks I carry over from my other vote, so ticks and counts agree.
  useEffect(() => {
    if (!hub || seeded.current) return;
    seeded.current = true;
    const me = folks.find((x) => x.me);
    if (me) { setDests(me.dests); setDates(me.dates); }
  }, [hub, folks]);
  // Counts come from the merged list, so one person is never counted twice.
  const tally = (kind: "dests" | "dates", id: string) => { const v = folks.filter((x) => x[kind].includes(id)); return { n: v.length, names: v.map((x) => x.name) }; };
  const people: Person[] = useMemo(() => {
    if (!hub) return [];
    const l: Person[] = folks.map((x, i) => ({ id: `p${i}`, name: x.name, from: x.me ? myFrom : (x.from ?? ""), budget: x.me ? myBudget : (x.budget ?? 0), me: x.me }));
    if (myFrom && !l.some((x) => x.me)) l.push({ id: `p${l.length}`, name: name || "You", from: myFrom, budget: myBudget, me: true });
    return l;
  }, [hub, folks, myFrom, myBudget, name]);
  const mine = (from: string, budget: number) => { setMyFrom(from); setMyBudget(budget); void vote(dests, dates, name, from, budget); };
  const url = `${origin}/hub/${id}`;
  const toggle = (kind: "dests" | "dates", v: string) => {
    const cur = kind === "dests" ? dests : dates;
    const single = hub && hub.mode === "single";
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : single ? [v] : [...cur, v];
    (kind === "dests" ? setDests : setDates)(next);
    void vote(kind === "dests" ? next : dests, kind === "dates" ? next : dates, name);
  };

  const vote = async (d: string[], t: string[], nm: string, from = myFrom, budget = myBudget) => {
    setSaving(true);
    const mySeq = ++seq.current;
    if (d.length || t.length) trackStep("hubvote");
    try {
      try { localStorage.setItem(NAME_KEY, nm.trim()); } catch { /* blocked */ }
      const r = await fetch(`/api/hub/${id}/vote`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ voter: voterId(), name: nm, dests: d, dates: t, from, budget }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      const nh = (await r.json()) as Hub;
      if (mySeq === seq.current) setHub((p) => (p ? { ...nh, mine: p.mine } : nh)); // a newer tap is already on its way, its answer wins
    } catch (e) { toast(e instanceof Error && e.message ? e.message : "Couldn't save your vote. Try again"); load(); }
    if (mySeq === seq.current) setSaving(false);
  };
  const patch = async (body: unknown, done?: string) => {
    // locking and unlocking show at once; starting a list or sheet needs the server's answer first
    const lock = (body as { lock?: { dest?: string | null; date?: string | null } }).lock;
    const before = hub;
    if (lock && hub) {
      const locked = { ...hub.locked };
      if ("dest" in lock) { if (lock.dest) locked.dest = lock.dest; else delete locked.dest; }
      if ("date" in lock) { if (lock.date) locked.date = lock.date; else delete locked.date; }
      const place = !!locked.dest, dts = hub.dates.length > 0 && !!locked.date;
      const packing = !!hub.packId && place && dts;
      const steps = [place, ...(hub.dates.length ? [dts] : []), packing, hub.progress.costs];
      setHub({ ...hub, locked, suggest: { dest: locked.dest ? null : hub.suggest.dest, date: locked.date ? null : hub.suggest.date }, progress: { ...hub.progress, place, dates: dts, packing, done: steps.filter(Boolean).length } });
      if (done) toast(done);
    }
    if (!lock) setBusy(true); // a lock or reopen is already on screen, so nothing waits or is disabled while it saves
    try {
      const r = await fetch(`/api/hub/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      if (!lock) setHub((await r.json()) as Hub); // the screen already shows a lock; a late reply must not undo a newer tap
      if (done && !lock) toast(done);
    } catch (e) { if (lock && before) setHub(before); toast(e instanceof Error && e.message ? e.message : "Couldn't do that. Try again"); }
    if (!lock) setBusy(false);
  };
  const remove = async () => {
    setAskDelete(false);
    router.push("/hub"); // leave at once
    toast("Trip deleted");
    const r = await fetch(`/api/hub/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) toast("Couldn't delete the trip. It is still in your list");
  };
  const copy = () => { trackStep("hubinvite"); return navigator.clipboard?.writeText(url).then(() => toast("Link copied"), () => toast("Couldn't copy")); };

  if (hub === null) return <Shell><Skeleton className="h-96 rounded-xl" /></Shell>;
  if (!hub) return <Shell><div className="rounded-xl border border-line bg-surface p-8 text-center"><h1 className="text-xl font-semibold">This trip isn&apos;t available</h1><p className="mt-2 text-sm text-muted-foreground">The link may be wrong, or the organiser deleted the trip.</p></div></Shell>;

  const o = originOf(hub.from);
  const lockedDest = hub.locked.dest ? destOf(hub.locked.dest) : undefined;
  const lockedDate = hub.dates.find((d) => d.id === hub.locked.date);
  const p = hub.progress;
  const planned = !!hub.locked.dest && (!hub.dates.length || !!hub.locked.date);
  const planDest = destOf(hub.locked.dest ?? ""), planDate = hub.dates.find((x) => x.id === hub.locked.date);
  // once the place and dates are locked, the message announces the plan instead of asking for votes
  const share = waUrl(planned && planDest ? `We're going to ${planDest.name}${planDate ? ` on ${range(planDate.start, planDate.end)}` : ""}! 🎉 See the plan and what it costs each of us: ${url}` : inviteText(hub.title, url, p.done === p.of ? "open" : "vote"));
  const cD = new Map(hub.dests.map((d) => [d.id, tally("dests", d.id)])), cT = new Map(hub.dates.map((d) => [d.id, tally("dates", d.id)]));
  const maxD = Math.max(1, ...[...cD.values()].map((c) => c.n)), maxT = Math.max(1, ...[...cT.values()].map((c) => c.n));

  const top = (m: Map<string, { n: number }>) => { let b: string | null = null, n = 0; for (const [k, v] of m) if (v.n > n) { b = k; n = v.n; } return b; };
  const topD = top(cD), topT = top(cT);
  // "Leading" is worked out here from the same live counts as the order, so it moves with the tap instead of waiting for the server
  const clear = (m: Map<string, { n: number }>) => { const n = Math.max(0, ...[...m.values()].map((v) => v.n)); return n > 0 && [...m.values()].filter((v) => v.n === n).length === 1 ? top(m) : null; };
  const leadD = clear(cD), leadT = clear(cT);
  // most voted first; ties keep a fixed order so zero-vote rows never swap
  const byVotes = <T extends { id: string }>(l: T[], c: Map<string, { n: number }>) => {
    for (const x of l) if (!firstSeen.current.has(x.id)) firstSeen.current.set(x.id, firstSeen.current.size);
    return [...l].sort((a, b) => (c.get(b.id)?.n ?? 0) - (c.get(a.id)?.n ?? 0) || firstSeen.current.get(a.id)! - firstSeen.current.get(b.id)!);
  };
  const lockBtn = (label: string | null, on: () => void) => hub.mine ? (
    <button type="button" disabled={busy || !label} onClick={on} title={label ? "" : "Locks the most voted option once someone votes"} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-line px-4 text-sm font-semibold transition-colors enabled:border-primary enabled:bg-primary enabled:text-primary-foreground enabled:shadow-sm enabled:hover:opacity-90 disabled:bg-surface-2/50 disabled:text-muted-foreground disabled:opacity-70"><Lock className="size-4" /> {label ? `Lock ${label}` : "Lock top pick"}</button>
  ) : undefined;
  const steps: [string, boolean][] = [["Place", p.place], ...(hub.dates.length ? [["Dates", p.dates] as [string, boolean]] : []), ["Packing", p.packing], ["Costs", p.costs]];
  const firstOpen = steps.findIndex((x) => !x[1]);
  const voteHint = hub.mode === "single" ? "Pick one. Tapping another moves your vote." : "Pick as many as you like.";

  return (
    <Shell>
      {/* hero */}
      <div className="rounded-2xl border border-line bg-gradient-to-br from-primary/[0.12] via-surface to-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[clamp(1.6rem,4vw,2.4rem)] leading-tight font-semibold tracking-tight">{hub.title}</h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {o && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" /> From {o.name}</span>}
              {lockedDate && <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" /> {range(lockedDate.start, lockedDate.end)} · {stay(lockedDate.start, lockedDate.end)}</span>}
              <span className="inline-flex items-center gap-1"><Users className="size-3.5" /> {folks.length} {folks.length === 1 ? "person has" : "people have"} voted</span>
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <a href={share} onClick={() => trackStep("hubinvite")} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 flex-[2] items-center justify-center gap-2 rounded-xl bg-[#25D366] px-3 sm:px-5 text-sm font-semibold whitespace-nowrap text-white shadow-sm transition-opacity hover:opacity-90 sm:flex-none"><WhatsAppIcon className="size-[18px]" /> {planned ? "Share the plan" : "Invite on WhatsApp"}</a>
            <button type="button" onClick={copy} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 sm:px-4 text-sm font-medium whitespace-nowrap transition-colors hover:border-primary/60 hover:text-primary sm:flex-none"><Copy className="size-4" /> Copy link</button>
          </div>
        </div>
        <ol className="mt-5 grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label={`${p.done} of ${p.of} steps done`}>
          {steps.map(([l, done], n) => (
            <li key={l}>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full transition-[width,background-color] duration-500 ease-out", done ? "w-full bg-good" : n === firstOpen ? "w-full bg-primary" : "w-0 bg-primary")} /></div>
              <p className={cn("mt-1.5 flex items-center gap-1.5 text-xs font-medium transition-colors duration-500", done ? "text-good" : n === firstOpen ? "text-foreground" : "text-muted-foreground")}>
                {done ? <Check key="c" className="size-3.5 animate-in zoom-in-50 duration-300" /> : <span key="n" className="grid size-4 place-items-center rounded-full border border-current text-[10px]">{n + 1}</span>}{l}
              </p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
        {/* main column */}
        <div className="min-w-0 space-y-5">
          <Card icon={Wallet} title="Your details" done={!!myFrom} hint="Pick your starting city and budget. Costs below update at once.">
            <MyDetails myFrom={myFrom} myBudget={myBudget} onMine={mine}>
              {!acct && (
                <div className="col-span-2 block sm:col-span-1"><span className="mb-1 block text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your name</span>
                  <input value={typed} onChange={(e) => setName(e.target.value)} onBlur={() => { if (hub.myVote && typed.trim() !== hub.myVote.name) void vote(dests, dates, typed); else try { localStorage.setItem(NAME_KEY, typed.trim()); } catch { /* blocked */ } }} maxLength={24} placeholder="Optional" aria-label="Your name" className="h-11 w-full rounded-xl border border-line bg-surface-2/50 px-3 text-sm outline-none focus:border-primary/60" /></div>
              )}
            </MyDetails>
            <p className="mt-2.5 text-xs text-muted-foreground" aria-live="polite">{acct ? `Voting as ${acct}. ` : ""}{saving ? "Saving…" : hub.myVote ? "Saved. Every change saves on its own." : "Nothing saved yet."}</p>
          </Card>

          <Card icon={MapPin} title="Where to go" done={p.place} hint={lockedDest ? undefined : voteHint} action={lockedDest ? undefined : lockBtn(topD && destOf(topD)?.name || null, () => topD && patch({ lock: { dest: topD } }, `${destOf(topD)?.name} locked in`))}>
            {lockedDest ? (
              <div className="flex items-center gap-3 rounded-xl border border-good/40 bg-good/10 p-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-good/20 text-good"><Check className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-good uppercase"><Lock className="size-3" /> Locked in</span><b className="flex items-center gap-2 text-base"><DestIcon d={lockedDest} className="size-4 shrink-0" /><span className="truncate">{lockedDest.name}</span></b></span>
                {hub.mine && hub.dests.length > 1 && <button type="button" disabled={busy} onClick={() => patch({ lock: { dest: null } })} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-muted-foreground transition-colors enabled:hover:border-primary/60 enabled:hover:text-primary"><LockOpen className="size-3.5" /> Reopen</button>}
              </div>
            ) : (
              <ul className="relative space-y-2">
                {byVotes(hub.dests, cD).map((t) => {
                  const d = destOf(t.id);
                  if (!d) return null;
                  const on = dests.includes(t.id);
                  const c = cD.get(t.id)!;
                  return (
                    <li key={t.id} ref={flip("d:" + t.id)} className="flex items-stretch gap-2">
                      <button type="button" onClick={() => toggle("dests", t.id)} aria-pressed={on} className={cn("relative min-w-0 flex-1 overflow-hidden rounded-lg border p-3 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-line hover:border-primary/50")}>
                        <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-500" style={{ width: `${(c.n / maxD) * 100}%` }} />
                        <span className="relative flex items-center gap-3">
                          <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                          <DestIcon d={d} className="size-5" />
                          <span className="min-w-0 flex-1"><b className="block truncate text-sm">{d.name}</b>{c.names.length > 0 && <span className="block truncate text-xs text-muted-foreground">{c.names.join(", ")}</span>}</span>
                          {leadD === t.id && <span className="rounded-full bg-good/15 px-2 py-0.5 text-[11px] font-semibold text-good">Leading</span>}
                          <b className="tabular-nums">{c.n}</b>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {hub.dates.length > 0 && (
            <Card icon={CalendarDays} title="When to go" done={p.dates} hint={lockedDate ? undefined : voteHint} action={lockedDate ? undefined : lockBtn(topT ? "top dates" : null, () => topT && patch({ lock: { date: topT } }, "Dates locked in"))}>
              {lockedDate ? (
                <div className="flex items-center gap-3 rounded-xl border border-good/40 bg-good/10 p-3.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-good/20 text-good"><Check className="size-5" /></span>
                  <span className="min-w-0 flex-1"><span className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-good uppercase"><Lock className="size-3" /> Locked in</span><b className="block text-base">{range(lockedDate.start, lockedDate.end)}</b><span className="block text-xs text-muted-foreground">{stay(lockedDate.start, lockedDate.end)}</span></span>
                  {hub.mine && <button type="button" disabled={busy} onClick={() => patch({ lock: { date: null } })} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-muted-foreground transition-colors enabled:hover:border-primary/60 enabled:hover:text-primary"><LockOpen className="size-3.5" /> Reopen</button>}
                </div>
              ) : (
                <ul className="relative space-y-2">
                  {byVotes(hub.dates, cT).map((t) => {
                    const on = dates.includes(t.id);
                    const c = cT.get(t.id)!;
                    return (
                      <li key={t.id} ref={flip("t:" + t.id)} className="flex items-stretch gap-2">
                        <button type="button" onClick={() => toggle("dates", t.id)} aria-pressed={on} className={cn("relative min-w-0 flex-1 overflow-hidden rounded-lg border p-3 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-line hover:border-primary/50")}>
                          <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-500" style={{ width: `${(c.n / maxT) * 100}%` }} />
                          <span className="relative flex items-center gap-3">
                            <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                            <span className="min-w-0 flex-1"><b className="block text-sm">{range(t.start, t.end)}</b><span className="block text-xs text-muted-foreground">{stay(t.start, t.end)}</span>{c.names.length > 0 && <span className="block truncate text-xs text-muted-foreground">{c.names.join(", ")}</span>}</span>
                            {leadT === t.id && <span className="rounded-full bg-good/15 px-2 py-0.5 text-[11px] font-semibold text-good">Leading</span>}
                            <b className="tabular-nums">{c.n}</b>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          )}

          <Card icon={Wallet} title="What it costs each of you" done={!!myFrom && people.filter((x) => x.from).length > 0} hint="Every place, from each person's own city.">
            <GroupCosts dests={hub.dests.map((t) => t.id)} dates={hub.dates} lockedDate={hub.locked.date} lockedDest={hub.locked.dest} people={people} canAdd={hub.mine} onAdd={(d) => patch({ addDest: d }, "Place added to the vote")} busy={busy} />
          </Card>
        </div>

        {/* side column */}
        <aside className="space-y-5 lg:sticky lg:top-[84px]">
          <Card icon={Users} title={`Who's in (${folks.length})`} done={false}>
            {folks.length === 0 ? <p className="text-sm text-muted-foreground">No votes yet. Share the link and votes show up here.</p> : (
              <ul className="space-y-2">
                {folks.map((x, i) => (
                  <li key={i} className="rounded-lg border border-line p-2.5">
                    <div className="flex items-center gap-2 text-sm font-semibold"><span className="grid size-6 place-items-center rounded-full bg-primary/15 text-[11px] text-primary">{x.name.slice(0, 1).toUpperCase()}</span>{x.name}{x.me && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">You</span>}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {x.from && <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs"><MapPin className="size-3" />{originOf(x.from)?.name ?? x.from}{x.budget ? ` · ₹${x.budget.toLocaleString("en-IN")}` : ""}</span>}
                      {x.dests.map((id) => <span key={id} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{destOf(id)?.name ?? id}</span>)}
                      {x.dates.map((id) => { const d = hub.dates.find((t) => t.id === id); return d ? <span key={id} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{range(d.start, d.end)}</span> : null; })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card icon={Backpack} title="Packing list" done={p.packing}>
            {hub.packId ? (
              <>
                <button type="button" disabled={!p.place || !p.dates} onClick={() => setPackOpen(true)} className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:bg-surface-2 disabled:text-muted-foreground">Open the packing list</button>
                {(!p.place || !p.dates) && <p className="mt-2 rounded-lg bg-primary/10 px-3 py-2 text-xs font-medium text-foreground">{!p.place && !p.dates ? "The place and dates were reopened" : !p.place ? "The place was reopened" : "The dates were reopened"}. Lock {!p.place && !p.dates ? "them" : "it"} again and the list updates to match. Your ticks are kept.</p>}
              </>
            ) : hub.mine ? (
              <><button type="button" disabled={busy || !p.place || !p.dates} onClick={() => patch({ createPack: true }, "Packing list started").then(() => setPackOpen(true))} className="h-10 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary disabled:opacity-50">Start a shared list</button>{(!p.place || !p.dates) && <p className="mt-2 rounded-lg bg-primary/10 px-3 py-2 text-xs font-medium text-foreground">{!p.place && !p.dates ? "Lock the place and the dates first" : !p.dates ? (hub.dates.length ? "Place is locked. Now lock the dates" : "This trip has no dates, and the list needs them") : "Dates are locked. Now lock the place"}, so the list fits the trip.</p>}</>
            ) : <p className="text-sm text-muted-foreground">The organiser hasn&apos;t started one yet.</p>}
            <p className="mt-2 text-xs text-muted-foreground">Everyone ticks the same list. Friends sign in with Google to open it.</p>
          </Card>
          <Card icon={Receipt} title="Split costs" done={p.costs}>
            {hub.splitId ? (
              <button type="button" onClick={() => setSplitOpen(true)} className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Open the cost sheet</button>
            ) : hub.mine ? (
              <button type="button" disabled={busy} onClick={() => patch({ createSplit: true }, "Cost sheet started").then(() => setSplitOpen(true))} className="h-10 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary disabled:opacity-50">Start a cost sheet</button>
            ) : <p className="text-sm text-muted-foreground">The organiser hasn&apos;t started one yet.</p>}
            <p className="mt-2 text-xs text-muted-foreground">Add who paid what and see who owes whom. Friends sign in with Google to join.</p>
          </Card>

          {!hub.mine && hub.myVote && (
            <a href="/" className="block rounded-2xl border border-primary/30 bg-primary/[0.07] p-4 transition-colors hover:border-primary/60">
              <b className="block text-[15px]">Planning your own trip?</b>
              <span className="mt-0.5 block text-xs text-muted-foreground">Pick your city and budget and Pocketways shows where you can go, what it costs and a day-by-day plan. Free, no sign-in.</span>
              <span className="mt-2 inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground">Plan a trip</span>
            </a>
          )}

          {hub.mine && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
              <span className="text-muted-foreground">You started this trip.{lockedDest && lockedDate ? ` ${lockedDest.name}, ${MONTHS[Number(lockedDate.start.slice(5, 7)) - 1]}.` : ""}</span>
              <button type="button" onClick={() => setAskDelete(true)} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-bad hover:bg-bad/10"><Trash2 className="size-3.5" /> Delete trip</button>
            </div>
          )}
        </aside>
      </div>

      <ConfirmDialog open={askDelete} title="Delete this group trip?" text="Votes and links are lost for everyone. This can't be undone." confirmLabel="Delete trip" onConfirm={remove} onCancel={() => setAskDelete(false)} />
      {hub.splitId && <SplitDrawer id={hub.splitId} open={splitOpen} onOpenChange={setSplitOpen} />}
      {hub.packId && <PackDrawer key={`${hub.packId}:${hub.locked.dest}:${hub.locked.date}`} id={hub.packId} open={packOpen} onOpenChange={setPackOpen} />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[1120px] px-4 pt-[92px] pb-16">
        <Link href="/hub" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Group trips</Link>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

function Card({ icon: Icon, title, done, hint, action, children }: { icon: typeof MapPin; title: string; done: boolean; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-2.5">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", done ? "bg-good/15 text-good" : "bg-primary/10 text-primary")}>{done ? <Check className="size-4" /> : <Icon className="size-4" />}</span>
        <div className="min-w-0 flex-1"><h2 className="text-[15px] leading-tight font-semibold">{title}</h2>{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>
        {action && <div className="w-full sm:ml-auto sm:w-auto [&>button]:w-full sm:[&>button]:w-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}
