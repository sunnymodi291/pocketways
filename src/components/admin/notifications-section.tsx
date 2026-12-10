"use client";

import { Bell, BellRing, Globe, Loader2, Monitor, Search, Send, Smartphone, Tablet, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/kit";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Badge, ConfirmDialog, EmptyState, Segmented } from "./ui";

type Segment = "alerts" | "trips" | "nosave" | "new";
type Audience = "all" | "admins" | "me" | "user" | Segment;
type Tab = "send" | "history" | "devices" | "settings";
type Row = { id: string; userId: string | null; name: string; email: string; admin: boolean; device: string; phone: boolean; kind: "phone" | "tablet" | "computer" | "unknown"; service: string; created: number; welcomed: boolean };
type Person = { id: string; name: string; email: string; devices: number };
type Entry = { id: number; at: number; kind: string; title: string; body: string; to: string; by: string; sent: number; total: number; opened: number };
type Later = { id: number; at: number; title: string; body: string; to: string; by: string };
type Data = {
  configured: boolean;
  devices: { total: number; signedIn: number; anonymous: number; admins: number; people: number };
  settings: Record<string, boolean>;
  week: { runs: number; sent: number; total: number };
  segments?: Record<Segment, number> | null;
};
const SEGS: { value: Segment; label: string; hint: string }[] = [
  { value: "alerts", label: "Fare alert people", hint: "Set a fare alert" },
  { value: "trips", label: "Trip savers", hint: "Saved at least one trip" },
  { value: "nosave", label: "No saved trip yet", hint: "Signed in, nothing saved" },
  { value: "new", label: "New this week", hint: "Joined in the last 7 days" },
];
type Pending = Entry & { pending?: boolean };

const KIND: Record<string, string> = { fareAlert: "Fare alert", fareTip: "Price tip", tripReminder: "Trip reminder", install: "Install alert", welcome: "Welcome", manual: "Sent by hand" };
const SWITCHES: [key: string, label: string, blurb: string][] = [
  ["push.all", "Notifications", "The main switch. Off stops everything on this page, including ones you send yourself."],
  ["push.fareAlert", "Fare alerts", "When a flight gets cheaper than the price someone set."],
  ["push.fareTip", "Price-drop tips", "When a place someone saved is much cheaper than usual."],
  ["push.tripReminder", "Trip reminders", "The day before someone's trip."],
  ["push.install", "App installs", "Tell admins when someone installs the app, and welcome that person."],
];
const WHO: { value: Audience; label: string; hint: string }[] = [
  { value: "me", label: "Just me", hint: "A test to your own devices" },
  { value: "user", label: "One person", hint: "Someone who turned notifications on" },
  { value: "admins", label: "Admins", hint: "Everyone who runs the site" },
  { value: "all", label: "Everyone", hint: "All devices with notifications on" },
];
const GROUPS: { value: Audience; label: string; hint: string }[] = [
  { value: "admins", label: "Admins", hint: "Everyone who runs the site" },
  { value: "all", label: "Everyone", hint: "All devices with notifications on" },
  ...SEGS,
];
/** The page a notification should open for each audience, filled in until the admin types their own. */
const PAGE: Record<Audience, string> = { me: "/", user: "/", admins: "/admin", all: "/", alerts: "/account", trips: "/long-weekends", nosave: "/", new: "/guides" };
const KIND_ICON = { phone: Smartphone, tablet: Tablet, computer: Monitor, unknown: Globe } as const;
const when = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const field = "w-full rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-primary";

/** Admins: send a notification, see what was sent, see who has notifications on, and choose which kinds go out. */
export function NotificationsSection() {
  const [d, setD] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<Tab>("send");
  const [audience, setAudience] = useState<Audience>("me");
  const [person, setPerson] = useState<Person | null>(null);
  const [find, setFind] = useState("");
  const [found, setFound] = useState<Person[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [urlEdited, setUrlEdited] = useState(false);
  const choose = (a: Audience) => { setAudience(a); if (a !== "user") setPerson(null); if (!urlEdited) setUrl(PAGE[a]); };
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const [view, setView] = useState<"all" | "signed" | "anon">("all");
  const [q, setQ] = useState("");
  const [hist, setHist] = useState<"all" | "auto" | "hand">("all");
  const [shown, setShown] = useState(15);
  // the page opens with counts only; each tab loads its own list the first time it is opened, then keeps it
  const [list, setList] = useState<{ list: Row[]; total: number } | null>(null);
  const [history, setHistory] = useState<Pending[] | null>(null);
  const [later, setLater] = useState<Later[] | null>(null);
  const [when_, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState(""); // the chosen time, as the browser's date and time box gives it

  useEffect(() => {
    fetch("/api/admin/notifications", { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setFailed(true));
  }, []);
  useEffect(() => {
    if (tab === "devices" && !list) fetch("/api/admin/notifications?part=devices", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setList(j)).catch(() => {});
    if (tab === "send" && !later) fetch("/api/admin/notifications?part=scheduled", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setLater(j.scheduled)).catch(() => {});
    if ((tab === "history") && !history) fetch("/api/admin/notifications?part=history", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setHistory(j.history)).catch(() => {});
  }, [tab, list, history, later]);

  useEffect(() => {
    if (audience !== "user" || person) return;
    const t = setTimeout(() => {
      fetch(`/api/admin/notifications?find=${encodeURIComponent(find)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : { users: [] })).then((j: { users: Person[] }) => setFound(j.users)).catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [find, audience, person]);

  const rows = useMemo(() => (list?.list ?? []).filter((r) => (view === "all" || (view === "signed") === !!r.userId) && (!q.trim() || `${r.name} ${r.email} ${r.device}`.toLowerCase().includes(q.trim().toLowerCase()))), [list, view, q]);
  const entries = useMemo(() => (history ?? []).filter((h) => hist === "all" || (hist === "hand") === (h.kind === "manual")), [history, hist]);

  if (failed) return <div className="rounded-xl border border-line bg-surface p-6 text-sm text-muted-foreground">Couldn&apos;t load notifications. Refresh to try again.</div>;
  if (!d) return <div className="space-y-3"><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>;

  const flip = async (key: string, on: boolean) => {
    const before = d;
    setD({ ...d, settings: { ...d.settings, [key]: on } }); // switches at once, put back if saving fails
    const r = await fetch("/api/admin/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes: { [key]: on } }) }).catch(() => null);
    if (!r?.ok) { setD(before); toast("Couldn't save that"); } else toast(`${SWITCHES.find((x) => x[0] === key)?.[1]}: ${on ? "on" : "off"}`);
  };

  const devices = audience === "all" ? d.devices.total : audience === "admins" ? d.devices.admins : audience in (d.segments ?? {}) ? (d.segments?.[audience as Segment] ?? 0) : audience === "user" ? (person?.devices ?? 0) : 0;
  const solo = audience === "me" || audience === "user";
  const atSec = at ? Math.floor(new Date(at).getTime() / 1000) : 0;
  const tooSoon = when_ === "later" && (!atSec || atSec < Math.floor(Date.now() / 1000) + 120);
  const valid = title.trim() && body.trim() && (audience !== "user" || person) && !tooSoon;
  const on = d.settings["push.all"];
  const refreshLater = () => fetch("/api/admin/notifications?part=scheduled", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => j && setLater(j.scheduled)).catch(() => {});
  const schedule = async () => {
    setBusy(true); setAsk(false);
    try {
      const r = await fetch("/api/admin/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, body, url, audience, userId: person?.id, at: atSec }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't schedule it");
      toast(`Scheduled for ${when(atSec)}`);
      setTitle(""); setBody(""); { setUrl(PAGE[audience]); setUrlEdited(false); }; setWhen("now"); setAt("");
      void refreshLater();
    } finally { setBusy(false); }
  };
  const cancel = async (id: number) => {
    const before = later;
    setLater((l) => (l ? l.filter((x) => x.id !== id) : l));
    const r = await fetch(`/api/admin/notifications?id=${id}`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) toast("Cancelled"); else { setLater(before); toast("It was already sent or cancelled"); void refreshLater(); }
  };
  const send = async () => {
    // it shows in History at once as "Sending"; the server's answer fills in how many devices got it
    const tmp: Pending = { id: -Date.now(), at: Math.floor(Date.now() / 1000), kind: "manual", title, body, to: audience === "all" ? "everyone" : audience === "admins" ? "admins" : SEGS.find((x) => x.value === audience)?.label ?? (audience === "me" ? "just me" : (person?.name || person?.email || "")), by: "you", sent: 0, total: devices, opened: 0, pending: true };
    const sentTitle = title, sentBody = body, sentUrl = url;
    setBusy(true);
    setHistory((h) => (h ? [tmp, ...h] : h));
    setAsk(false);
    if (!solo) { setTitle(""); setBody(""); { setUrl(PAGE[audience]); setUrlEdited(false); }; } // ready for the next one
    try {
      const r = await fetch("/api/admin/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: sentTitle, body: sentBody, url: sentUrl, audience, userId: person?.id }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; sent?: number; total?: number };
      if (!r.ok) {
        setHistory((h) => (h ? h.filter((x) => x.id !== tmp.id) : h));
        if (!solo) { setTitle(sentTitle); setBody(sentBody); setUrl(sentUrl); } // give the text back so nothing is lost
        return void toast(j.error || "Couldn't send it");
      }
      const done = { ...tmp, id: tmp.id, sent: j.sent ?? 0, total: j.total ?? 0, pending: false };
      setHistory((h) => (h ? h.map((x) => (x.id === tmp.id ? done : x)) : h));
      setD((x) => (x ? { ...x, week: { runs: x.week.runs + 1, sent: x.week.sent + done.sent, total: x.week.total + done.total } } : x));
      toast(j.total ? `Sent to ${plural(j.sent ?? 0, "device")} of ${j.total}` : audience === "me" ? "You have no device with notifications on" : "No devices to send to");
    } catch {
      setHistory((h) => (h ? h.filter((x) => x.id !== tmp.id) : h));
      toast("Couldn't send it");
    } finally { setBusy(false); }
  };
  const writeTo = (r: Row) => {
    if (!r.userId) return;
    setPerson({ id: r.userId, name: r.name, email: r.email, devices: (list?.list ?? []).filter((x) => x.userId === r.userId).length || 1 });
    setAudience("user");
    setTab("send");
  };

  return (
    <div className="space-y-4">
      {!d.configured && <div role="status" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">Notifications are not set up on this server yet. Add <code>VAPID_PUBLIC_KEY</code> and <code>VAPID_PRIVATE_KEY</code> (make them with <code>node scripts/vapid-keys.mjs</code>) and restart.</div>}
      {d.configured && !on && <div role="status" className="rounded-xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">Notifications are switched off. Turn them on in the Settings tab.</div>}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {([["Devices", d.devices.total, "with notifications on"], ["People", d.devices.people, "signed in"], ["Sent this week", d.week.runs, `${d.week.sent} of ${d.week.total} reached`]] as const).map(([l, v, n]) => (
          <div key={l} className="min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 sm:px-4 sm:py-3"><span className="block truncate text-xs text-muted-foreground">{l}</span><b className="mt-0.5 block text-xl tabular-nums sm:text-2xl">{v}</b><span className="block truncate text-[11px] text-muted-foreground sm:text-xs">{n}</span></div>
        ))}
      </div>

      <div className="overflow-x-auto"><Segmented value={tab} onChange={setTab} label="Notifications" options={[{ value: "send", label: "Send" }, { value: "history", label: "History" }, { value: "devices", label: "Devices" }, { value: "settings", label: "Settings" }]} /></div>

      {tab === "send" && (
        <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-sm font-semibold">1. Who gets it?</h3>
                <Dropdown label="Who gets it" value={audience} onChange={(v) => choose(v as Audience)} triggerClassName="h-11 rounded-xl bg-surface-2/60 px-3 text-sm"
                  options={[
                    { v: "me", label: "Just me (a test to my own devices)" },
                    { v: "user", label: "One person (I will pick them)" },
                    { v: "all", label: `Everyone · ${plural(d.devices.total, "device")}` },
                    { v: "admins", label: `Admins · ${plural(d.devices.admins, "device")}` },
                    ...(d.segments ? SEGS.map((w) => ({ v: w.value, label: `${w.label} · ${plural(d.segments?.[w.value] ?? 0, "device")}` })) : []),
                  ]} />
                <p className="mt-1.5 text-xs text-muted-foreground">{[...WHO, ...GROUPS].find((w) => w.value === audience)?.hint}.</p>
                {audience === "user" && (
                  <div className="mt-3">
                    {person ? (
                      <div className="flex items-center gap-3 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">{(person.name || person.email)[0]?.toUpperCase()}</span>
                        <span className="min-w-0 flex-1 text-sm"><b className="block truncate">{person.name || person.email}</b><span className="block truncate text-xs text-muted-foreground">{person.email} · {plural(person.devices, "device")}</span></span>
                        <button type="button" onClick={() => { setPerson(null); setFind(""); }} aria-label="Pick someone else" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-surface-2"><X className="size-4" /></button>
                      </div>
                    ) : (
                      <>
                        <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search by name or email" aria-label="Find a person" className={cn(field, "h-10 pl-9")} /></div>
                        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-lg border border-line">
                          {found.map((p) => (
                            <li key={p.id}><button type="button" onClick={() => setPerson(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2">
                              <span className="min-w-0 flex-1"><b className="block truncate font-medium">{p.name || p.email}</b><span className="block truncate text-xs text-muted-foreground">{p.email}</span></span>
                              <Badge>{plural(p.devices, "device")}</Badge>
                            </button></li>
                          ))}
                          {!found.length && <li className="px-3 py-3 text-xs text-muted-foreground">{find ? "No one with notifications on matches that." : "Only people who turned notifications on are listed."}</li>}
                        </ul>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold">2. Write it</h3>
                <label className="block"><span className="mb-1.5 flex justify-between text-xs text-muted-foreground"><span>Title</span><span className="tabular-nums">{title.length}/60</span></span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Long weekend coming up" className={cn(field, "h-10")} /></label>
                <label className="block"><span className="mb-1.5 flex justify-between text-xs text-muted-foreground"><span>Message</span><span className="tabular-nums">{body.length}/160</span></span><textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={160} rows={3} placeholder="Plan it with friends in a few taps." className={cn(field, "resize-none py-2")} /></label>
                <label className="block"><span className="mb-1.5 block text-xs text-muted-foreground">Page it opens <span className="text-muted-foreground/70">(filled in for this group, change it if you like)</span></span><input value={url} onChange={(e) => { setUrl(e.target.value); setUrlEdited(true); }} maxLength={200} placeholder="/long-weekends" className={cn(field, "h-10")} /></label>
              </div>

            </div>

            <div className="lg:sticky lg:top-4 lg:self-start">
              <h3 className="mb-2 text-sm font-semibold">3. Preview and send</h3>
              <div className="rounded-2xl border border-line bg-surface-2/60 p-3.5">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><Bell className="size-4" /></span>
                  <div className="min-w-0 text-sm"><b className="block truncate">{title || "Title"}</b><span className="block break-words text-xs text-muted-foreground">{body || "Your message appears here."}</span><span className="mt-1 block text-[11px] text-muted-foreground">Pocketways · now</span></div>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <b className="block text-xs font-semibold tracking-wide text-muted-foreground uppercase">When</b>
                <Segmented value={when_} onChange={setWhen} label="When" fill options={[{ value: "now", label: "Send now" }, { value: "later", label: "Schedule" }]} />
                {when_ === "later" && (
                  <>
                    <input type="datetime-local" value={at} min={new Date(Date.now() - new Date().getTimezoneOffset() * 6e4 + 3 * 6e4).toISOString().slice(0, 16)} onChange={(e) => setAt(e.target.value)} aria-label="Send at" className={cn(field, "h-10")} />
                    <p className="text-xs text-muted-foreground">Goes out once that time passes: within minutes if an outside timer calls the scheduled job, otherwise with the daily job or when an admin opens this page. You can cancel it until then.</p>
                  </>
                )}
              </div>
              <Button type="button" className="mt-3 w-full" disabled={!valid || busy || !d.configured || !on} onClick={() => (solo ? void (when_ === "later" ? schedule() : send()) : setAsk(true))}>
                {busy ? <Loader2 className="animate-spin" /> : <Send />} {when_ === "later" ? "Schedule it" : audience === "me" ? "Send test to me" : audience === "user" ? "Send to this person" : "Send now"}
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">{audience === "me" ? "Goes to your own devices." : `Will reach ${plural(devices, "device")}.`} {when_ === "later" ? "You can cancel it before it goes." : "It can't be taken back."}</p>
            </div>
          </div>
        </section>
      )}

      {tab === "send" && later && later.length > 0 && (
        <section className="rounded-xl border border-line bg-surface">
          <header className="border-b border-line px-4 py-3 text-sm font-semibold">Scheduled <span className="font-normal text-muted-foreground">({later.length})</span></header>
          <ul className="divide-y divide-line">
            {later.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <span className="min-w-0 flex-1 basis-56 text-sm"><b className="block truncate font-medium">{x.title}</b><span className="block truncate text-xs text-muted-foreground">To {x.to || "a person"} · goes out {when(x.at)} · by {x.by}</span></span>
                <Button type="button" variant="outline" size="sm" onClick={() => void cancel(x.id)}>Cancel</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "history" && (
        <section className="rounded-xl border border-line bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <span className="text-sm text-muted-foreground">Every notification the app sent, newest first.</span>
            <Segmented value={hist} onChange={(v) => { setHist(v); setShown(15); }} label="Show" options={[{ value: "all", label: "All" }, { value: "auto", label: "Automatic" }, { value: "hand", label: "By hand" }]} />
          </header>
          {!history ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div> : !entries.length ? <EmptyState icon={BellRing} title="Nothing sent yet" text="Fare alerts, price tips, reminders, install alerts and anything you send will show up here." /> : (
            <>
              <ul className="divide-y divide-line">
                {entries.slice(0, shown).map((h) => (
                  <li key={h.id} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-3">
                    <span className="min-w-0 flex-1 basis-56 text-sm">
                      <b className="block truncate font-medium">{h.title}</b>
                      <span className="block truncate text-xs text-muted-foreground">To {h.to || "a person"} · {when(h.at)}{h.by !== "system" ? ` · by ${h.by}` : ""}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={h.kind === "manual" ? "primary" : "muted"}>{KIND[h.kind] ?? h.kind}</Badge>
                      {h.pending ? <Badge tone="muted"><Loader2 className="mr-1 size-3 animate-spin" />Sending</Badge> : <><Badge tone={h.total && h.sent === h.total ? "good" : "warn"}>{h.total ? `${h.sent} of ${h.total} reached` : "No devices"}</Badge>{h.sent > 0 && <Badge tone={h.opened ? "primary" : "muted"}>{h.opened} opened</Badge>}</>}
                    </span>
                  </li>
                ))}
              </ul>
              {entries.length > shown && <div className="border-t border-line p-3 text-center"><Button type="button" variant="outline" size="sm" onClick={() => setShown(shown + 15)}>Show more</Button></div>}
            </>
          )}
        </section>
      )}

      {tab === "devices" && (
        <section className="rounded-xl border border-line bg-surface">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <span className="relative"><Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search devices" className="h-9 w-44 rounded-lg border border-line bg-surface-2 pr-2 pl-8 text-sm outline-none focus:border-primary" /></span>
            <Segmented value={view} onChange={setView} label="Show" options={[{ value: "all", label: "All" }, { value: "signed", label: "Signed in" }, { value: "anon", label: "Not signed in" }]} />
          </header>
          {!list ? <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}</div> : !rows.length ? <EmptyState icon={BellRing} title="No devices" text={list && list.total ? "Nothing matches that." : "Devices appear here once people allow notifications."} /> : (
            <ul className="divide-y divide-line">
              {rows.map((r) => {
                const Icon = KIND_ICON[r.kind] ?? Globe;
                return (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
                    <span className="min-w-0 flex-1 basis-48">
                      <b className="block truncate text-sm font-medium">{r.userId ? (r.name || r.email) : "Not signed in"}{r.admin && <span className="ml-2 align-middle"><Badge tone="primary">Admin</Badge></span>}</b>
                      <span className="block truncate text-xs text-muted-foreground">{r.device} · added {when(r.created)}</span>
                    </span>
                    {r.userId && <Button type="button" variant="outline" size="sm" onClick={() => writeTo(r)}><Send /> Message</Button>}
                  </li>
                );
              })}
            </ul>
          )}
          {list && list.total > list.list.length && <p className="border-t border-line px-4 py-2.5 text-xs text-muted-foreground">Showing the newest {list.list.length} of {list.total}.</p>}
        </section>
      )}

      {tab === "settings" && (
        <section className="rounded-xl border border-line bg-surface">
          <header className="border-b border-line px-4 py-3 text-sm text-muted-foreground">Choose which notifications the app sends on its own.</header>
          <ul className="divide-y divide-line">
            {SWITCHES.map(([key, label, blurb], i) => (
              <li key={key} className={cn("flex items-start justify-between gap-4 px-4 py-3.5", i > 0 && !on && "opacity-60")}>
                <div className="min-w-0"><label htmlFor={key} className="text-sm font-medium">{label}</label><p className="mt-0.5 text-xs text-muted-foreground">{blurb}</p></div>
                <Switch id={key} checked={!!d.settings[key]} onCheckedChange={(v) => flip(key, v)} aria-label={label} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog open={ask} busy={busy} danger={false} confirmLabel={when_ === "later" ? "Schedule it" : "Send now"} title={when_ === "later" ? `Schedule for ${atSec ? when(atSec) : "later"}?` : `Send to ${plural(devices, "device")}?`}
        text={`"${title}" goes to ${audience === "all" ? "everyone who has notifications on" : audience === "admins" ? "all admins" : SEGS.find((x) => x.value === audience)?.label ?? "this group"}. ${when_ === "later" ? "You can cancel it until then." : "It can't be taken back."} You can send to groups up to 5 times a day.`}
        onConfirm={() => (when_ === "later" ? void schedule() : void send())} onCancel={() => setAsk(false)} />
    </div>
  );
}
