"use client";

import { ArrowLeft, Check, CalendarDays, Copy, Lock, LockOpen, MapPin, Receipt, Trash2, Backpack, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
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
import { Header } from "./header";
import { PackDrawer } from "./pack-drawer";
import { SplitDrawer } from "./split-drawer";
import { DestIcon } from "./kit";
import { SiteFooter } from "./site-footer";

const NAME_KEY = "tw-hub-name";
const day = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const range = (a: string, b: string) => (a === b ? day(a) : `${day(a)} to ${day(b)} ${b.slice(0, 4)}`);

/** The shared page for a group trip: vote on where and when, the organiser locks the winners, then packing and costs. */
export function HubView({ id }: { id: string }) {
  const router = useRouter();
  const [hub, setHub] = useState<Hub | null | false>(null);
  const [dests, setDests] = useState<string[]>([]);
  const [dates, setDates] = useState<string[]>([]);
  const { isSignedIn, user } = useAccount();
  const [typed, setName] = useState("");
  // Signed in: the vote goes under the account name, nothing to type. Otherwise the name they typed.
  const acct = isSignedIn && user ? (user.name || user.email || "").split(/s+/)[0] : "";
  const name = acct || typed;
  const [saving, setSaving] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");

  const load = useCallback(async (first = false) => {
    try {
      const r = await fetch(`/api/hub/${id}?voter=${voterId()}`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const h = (await r.json()) as Hub;
      setHub(h);
      if (first && h.myVote) { setDests(h.myVote.dests); setDates(h.myVote.dates); setName(h.myVote.name); }
    } catch { setHub((p) => p || false); }
  }, [id]);
  useEffect(() => {
    setOrigin(location.origin);
    try { setName(localStorage.getItem(NAME_KEY) ?? ""); } catch { /* blocked */ }
    load(true);
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 15_000);
    return () => clearInterval(t);
  }, [load]);

  const url = `${origin}/hub/${id}`;
  const toggle = (kind: "dests" | "dates", v: string) => {
    const cur = kind === "dests" ? dests : dates;
    const single = hub && hub.mode === "single";
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : single ? [v] : [...cur, v];
    (kind === "dests" ? setDests : setDates)(next);
    void vote(kind === "dests" ? next : dests, kind === "dates" ? next : dates, name);
  };

  const vote = async (d: string[], t: string[], nm: string) => {
    setSaving(true);
    if (d.length || t.length) trackStep("hubvote");
    try {
      try { localStorage.setItem(NAME_KEY, nm.trim()); } catch { /* blocked */ }
      const r = await fetch(`/api/hub/${id}/vote`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ voter: voterId(), name: nm, dests: d, dates: t }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      setHub((await r.json()) as Hub);
    } catch (e) { toast(e instanceof Error && e.message ? e.message : "Couldn't save your vote. Try again"); load(); }
    setSaving(false);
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
      const steps = [place, ...(hub.dates.length ? [dts] : []), hub.progress.packing, hub.progress.costs];
      setHub({ ...hub, locked, suggest: { dest: locked.dest ? null : hub.suggest.dest, date: locked.date ? null : hub.suggest.date }, progress: { ...hub.progress, place, dates: dts, done: steps.filter(Boolean).length } });
      if (done) toast(done);
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/hub/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      setHub((await r.json()) as Hub);
      if (done && !lock) toast(done);
    } catch (e) { if (lock && before) setHub(before); toast(e instanceof Error && e.message ? e.message : "Couldn't do that. Try again"); }
    setBusy(false);
  };
  const remove = async () => {
    if (!confirm("Delete this group trip? Votes and links are lost for everyone.")) return;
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
  const share = waUrl(inviteText(hub.title, url, p.done === p.of ? "open" : "vote"));
  const maxD = Math.max(1, ...hub.dests.map((d) => d.n)), maxT = Math.max(1, ...hub.dates.map((d) => d.n));

  return (
    <Shell>
      <div className="rounded-2xl border border-line bg-gradient-to-br from-primary/[0.12] via-surface to-surface p-5 sm:p-7">
        <h1 className="text-[clamp(1.6rem,4vw,2.4rem)] leading-tight font-semibold tracking-tight">{hub.title}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {o && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" /> From {o.name}</span>}
          <span className="inline-flex items-center gap-1"><Users className="size-3.5" /> {hub.voters} {hub.voters === 1 ? "person has" : "people have"} voted</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2" aria-label={`${p.done} of ${p.of} steps done`}>
          {[["Place", p.place], ...(hub.dates.length ? [["Dates", p.dates]] : []), ["Packing", p.packing], ["Costs", p.costs]].map(([l, done]) => (
            <span key={String(l)} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", done ? "border-good/40 bg-good/10 text-good" : "border-line bg-surface/60 text-muted-foreground")}>
              {done ? <Check className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current opacity-50" />} {l}
            </span>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <a href={share} onClick={() => trackStep("hubinvite")} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"><WhatsAppIcon className="size-[18px]" /> Invite on WhatsApp</a>
          <button type="button" onClick={copy} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary"><Copy className="size-4" /> Copy link</button>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <div className="grid items-start gap-4 lg:grid-cols-2">
        {/* where */}
        <Card icon={MapPin} title="Where to go" done={p.place}>
          {lockedDest ? (
            <div className="flex items-center gap-3 rounded-lg border border-good/40 bg-good/10 p-3">
              <span className="grid size-10 place-items-center rounded-lg bg-surface"><DestIcon d={lockedDest} className="size-5" /></span>
              <b className="flex-1 text-base">{lockedDest.name}</b>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-good"><Lock className="size-3.5" /> Locked in</span>
              {hub.mine && hub.dests.length > 1 && <button type="button" disabled={busy} onClick={() => patch({ lock: { dest: null } })} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"><LockOpen className="size-3.5" /> Reopen</button>}
            </div>
          ) : (
            <ul className="space-y-2">
              {hub.dests.map((t) => {
                const d = destOf(t.id);
                if (!d) return null;
                const on = dests.includes(t.id);
                return (
                  <li key={t.id}>
                    <div className="flex items-stretch gap-2">
                      <button type="button" onClick={() => toggle("dests", t.id)} aria-pressed={on} className={cn("relative min-w-0 flex-1 overflow-hidden rounded-lg border p-3 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-line hover:border-primary/50")}>
                        <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-500" style={{ width: `${(t.n / maxD) * 100}%` }} />
                        <span className="relative flex items-center gap-3">
                          <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                          <DestIcon d={d} className="size-5" />
                          <span className="min-w-0 flex-1"><b className="block truncate text-sm">{d.name}</b>{t.names.length > 0 && <span className="block truncate text-xs text-muted-foreground">{t.names.join(", ")}</span>}</span>
                          <b className="tabular-nums">{t.n}</b>
                          {hub.suggest.dest === t.id && <span className="rounded-full bg-good/15 px-2 py-0.5 text-[11px] font-semibold text-good">Leading</span>}
                        </span>
                      </button>
                      {hub.mine && <button type="button" disabled={busy} onClick={() => patch({ lock: { dest: t.id } }, `${d.name} locked in`)} className="shrink-0 rounded-lg border border-line px-3 text-xs font-medium hover:border-primary/60 hover:text-primary">Lock</button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* when */}
        {hub.dates.length > 0 && (
          <Card icon={CalendarDays} title="When to go" done={p.dates}>
            {lockedDate ? (
              <div className="flex items-center gap-3 rounded-lg border border-good/40 bg-good/10 p-3">
                <b className="flex-1 text-base">{range(lockedDate.start, lockedDate.end)}</b>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-good"><Lock className="size-3.5" /> Locked in</span>
                {hub.mine && <button type="button" disabled={busy} onClick={() => patch({ lock: { date: null } })} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary"><LockOpen className="size-3.5" /> Reopen</button>}
              </div>
            ) : (
              <ul className="space-y-2">
                {hub.dates.map((t) => {
                  const on = dates.includes(t.id);
                  return (
                    <li key={t.id} className="flex items-stretch gap-2">
                      <button type="button" onClick={() => toggle("dates", t.id)} aria-pressed={on} className={cn("relative min-w-0 flex-1 overflow-hidden rounded-lg border p-3 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-line hover:border-primary/50")}>
                        <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/10 transition-[width] duration-500" style={{ width: `${(t.n / maxT) * 100}%` }} />
                        <span className="relative flex items-center gap-3">
                          <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-line")}>{on && <Check className="size-3.5" />}</span>
                          <span className="min-w-0 flex-1"><b className="block truncate text-sm">{range(t.start, t.end)}</b>{t.names.length > 0 && <span className="block truncate text-xs text-muted-foreground">{t.names.join(", ")}</span>}</span>
                          <b className="tabular-nums">{t.n}</b>
                          {hub.suggest.date === t.id && <span className="rounded-full bg-good/15 px-2 py-0.5 text-[11px] font-semibold text-good">Leading</span>}
                        </span>
                      </button>
                      {hub.mine && <button type="button" disabled={busy} onClick={() => patch({ lock: { date: t.id } }, "Dates locked in")} className="shrink-0 rounded-lg border border-line px-3 text-xs font-medium hover:border-primary/60 hover:text-primary">Lock</button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        </div>

        {/* your vote + who voted */}
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {(!lockedDest || (hub.dates.length > 0 && !lockedDate)) && (
            <Card icon={Check} title="Your vote" done={!!hub.myVote}>
              <p className="mb-3 text-xs text-muted-foreground">{hub.mode === "single" ? "Pick one place and one date. Tapping another moves your vote." : "Pick as many places and dates as you like."} One tap saves instantly. Tap again to take it back.</p>
              {acct ? <p className="text-sm">Voting as <b className="font-semibold">{acct}</b></p> : (
                <input value={typed} onChange={(e) => setName(e.target.value)} onBlur={() => { if (hub.myVote && typed.trim() !== hub.myVote.name) void vote(dests, dates, typed); else try { localStorage.setItem(NAME_KEY, typed.trim()); } catch { /* blocked */ } }} maxLength={24} placeholder="Your name (optional)" aria-label="Your name" className="h-10 w-full rounded-lg border border-line bg-surface-2/60 px-3 text-sm outline-none focus:border-primary/60" />
              )}
              <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">{saving ? "Saving…" : hub.myVote ? "Your vote is saved." : "You haven't voted yet."}</p>
            </Card>
          )}
          <Card icon={Users} title={`Who has voted (${hub.voters})`} done={false}>
            {hub.people.length === 0 ? <p className="text-sm text-muted-foreground">No votes yet. Share the link and votes show up here.</p> : (
              <ul className="space-y-2">
                {hub.people.map((x, i) => (
                  <li key={i} className="rounded-lg border border-line p-2.5">
                    <div className="flex items-center gap-2 text-sm font-semibold"><span className="grid size-6 place-items-center rounded-full bg-primary/15 text-[11px] text-primary">{x.name.slice(0, 1).toUpperCase()}</span>{x.name}{x.me && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">You</span>}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {x.dests.map((id) => <span key={id} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{destOf(id)?.name ?? id}</span>)}
                      {x.dates.map((id) => { const d = hub.dates.find((t) => t.id === id); return d ? <span key={id} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{range(d.start, d.end)}</span> : null; })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* packing and costs */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Card icon={Backpack} title="Packing list" done={p.packing}>
            {hub.packId ? (
              <button type="button" onClick={() => setPackOpen(true)} className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">Open the packing list</button>
            ) : hub.mine ? (
              <><button type="button" disabled={busy || !p.place || !p.dates} onClick={() => patch({ createPack: true }, "Packing list started").then(() => setPackOpen(true))} className="h-10 rounded-lg border border-line px-4 text-sm font-medium transition-colors hover:border-primary/60 hover:text-primary disabled:opacity-50">Start a shared list</button>{(!p.place || !p.dates) && <p className="mt-2 text-xs text-muted-foreground">Lock the place and dates first, so the list fits the trip.</p>}</>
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
        </div>

        {hub.splitId && <SplitDrawer id={hub.splitId} open={splitOpen} onOpenChange={setSplitOpen} />}
        {hub.packId && <PackDrawer id={hub.packId} open={packOpen} onOpenChange={setPackOpen} />}

        {hub.mine && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line p-3 text-sm">
            <span className="text-muted-foreground">You started this trip.{lockedDest && lockedDate ? ` ${lockedDest.name}, ${MONTHS[Number(lockedDate.start.slice(5, 7)) - 1]}.` : ""}</span>
            <button type="button" onClick={remove} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-bad hover:bg-bad/10"><Trash2 className="size-3.5" /> Delete trip</button>
          </div>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[1000px] px-4 pt-[92px] pb-16">
        <Link href="/hub" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Group trips</Link>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

function Card({ icon: Icon, title, done, children }: { icon: typeof MapPin; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><span className={cn("grid size-7 place-items-center rounded-lg", done ? "bg-good/15 text-good" : "bg-primary/10 text-primary")}>{done ? <Check className="size-4" /> : <Icon className="size-4" />}</span>{title}</h2>
      {children}
    </section>
  );
}
