"use client";

import { BedDouble, BellRing, Car, ChevronDown, ChevronLeft, ChevronRight, Download, ShoppingBag, Ticket, Utensils, type LucideIcon, ExternalLink, Link2, Loader2, Receipt, Search, Trash2, TrendingDown, Users, Vote } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dropdown } from "@/components/kit";
import { downloadXlsx } from "@/lib/xlsx";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog, EmptyState } from "./ui";
import { MONTHS, destOf, fmt, originOf } from "@/lib/engine";
import { cn } from "@/lib/utils";

export type DataSection = "users" | "polls" | "shares" | "reminders" | "splits" | "hubs";
type Row = Record<string, unknown> & { id: string };

const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dest = (id: unknown) => destOf(String(id))?.name ?? String(id);
const city = (id: unknown) => originOf(String(id))?.name ?? String(id);

const ICON = { users: Users, polls: Vote, shares: Link2, reminders: BellRing, splits: Receipt, hubs: Users } as const;
const CONFIG: Record<DataSection, { empty: string; noun: string; cols: { h: string; cell: (r: Row) => React.ReactNode }[]; text: (r: Row) => string; link?: (r: Row) => string; confirm: (r: Row) => string }> = {
  users: {
    empty: "No signed-in users yet.", noun: "user",
    cols: [
      { h: "Name", cell: (r) => String(r.name || "No name") },
      { h: "Email", cell: (r) => String(r.email ?? "") },
      { h: "Joined", cell: (r) => new Date(String(r.createdAt)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) },
    ],
    text: (r) => `${r.name} ${r.email}`,
    confirm: (r) => `Delete ${r.email || "this user"}? Their saved trips, reminders and share links are removed too. This cannot be undone.`,
  },
  polls: {
    empty: "No polls yet.", noun: "poll",
    cols: [
      { h: "Poll", cell: (r) => String(r.title) },
      { h: "Made by", cell: (r) => String(r.creator ?? "Guest") },
      { h: "Trips", cell: (r) => String(r.trips) },
      { h: "Votes", cell: (r) => String(r.votes) },
      { h: "Created", cell: (r) => day(Number(r.created)) },
    ],
    text: (r) => `${r.title} ${r.creator}`, link: (r) => `/poll/${r.id}`,
    confirm: (r) => `Delete the poll "${r.title}" and all its votes?`,
  },
  shares: {
    empty: "No shared trips yet.", noun: "link",
    cols: [
      { h: "Trip", cell: (r) => `${dest(r.destId)} · ${r.days} days` },
      { h: "From", cell: (r) => city(r.fromId) },
      { h: "Shared by", cell: (r) => String(r.email ?? "Deleted user") },
      { h: "Created", cell: (r) => day(Number(r.created)) },
    ],
    text: (r) => `${dest(r.destId)} ${r.email}`, link: (r) => `/t/${r.id}`,
    confirm: (r) => `Delete this share link? It stops opening for everyone.`,
  },
  reminders: {
    empty: "No reminders or fare alerts yet.", noun: "reminder",
    cols: [
      { h: "Type", cell: (r) => (r.kind === "trip" ? "Trip reminder" : "Fare alert") },
      { h: "Trip", cell: (r) => (r.kind === "trip" ? dest(r.destId) : `${city(r.fromId)} to ${dest(r.destId)}`) },
      { h: "When", cell: (r) => (r.kind === "trip" ? String(r.startDate ?? "") : `${MONTHS[Number(r.month ?? 1) - 1]} below ${fmt(Number(r.threshold ?? 0))}`) },
      { h: "For", cell: (r) => String(r.email ?? "Deleted user") },
    ],
    text: (r) => `${dest(r.destId)} ${r.email}`,
    confirm: () => "Delete this reminder?",
  },
  hubs: {
    empty: "No group trips yet.", noun: "group trip",
    cols: [
      { h: "Trip", cell: (r) => String(r.title) },
      { h: "Organiser", cell: (r) => String(r.email ?? "Deleted user") },
      { h: "Place", cell: (r) => (r.place ? dest(r.place) : `${r.options} to vote on`) },
      { h: "Dates", cell: (r) => (r.start ? `${day(Date.parse(String(r.start)) / 1000)} to ${day(Date.parse(String(r.end)) / 1000)}` : "Not locked") },
      { h: "Voters", cell: (r) => String(r.voters) },
      { h: "Created", cell: (r) => day(Number(r.created)) },
    ],
    text: (r) => `${r.title} ${r.email}`, link: (r) => `/hub/${r.id}`,
    confirm: (r) => `Delete the group trip "${r.title}"? Its votes and links are lost for everyone.`,
  },
  splits: {
    empty: "No split sheets yet.", noun: "split sheet",
    cols: [
      { h: "Sheet", cell: (r) => String(r.title) },
      { h: "Owner", cell: (r) => String(r.email ?? "Deleted user") },
      { h: "People", cell: (r) => `${r.members} (${r.joined} joined)` },
      { h: "Expenses", cell: (r) => String(r.expenses) },
      { h: "Payments", cell: (r) => String(r.settlements) },
      { h: "Total", cell: (r) => fmt(Number(r.total)) },
      { h: "Still owed", cell: (r) => (Number(r.unsettled) > 0 ? fmt(Number(r.unsettled)) : r.expenses ? "All settled" : "None") },
      { h: "Top category", cell: (r) => String(r.topCategory || "None") },
      { h: "Last expense", cell: (r) => String(r.lastExpense || "None") },
      { h: "Created", cell: (r) => day(Number(r.created)) },
      { h: "Updated", cell: (r) => day(Number(r.updated)) },
    ],
    text: (r) => `${r.title} ${r.email} ${r.id}`,
    confirm: (r) => `Delete the split sheet "${r.title}" with its ${r.expenses} expense${r.expenses === 1 ? "" : "s"}? It stops opening for everyone on it. This cannot be undone.`,
  },
};

interface SplitInfo {
  id: string; title: string; created: number; updated: number; rev: number; owner: string; total: number;
  byCategory: { category: string; amount: number }[];
  members: { name: string; joined: boolean; owner: boolean; email: string | null; invited: string | null; paid: number; owed: number; net: number }[];
  expenses: { id: string; title: string; date: string; category: string; amount: number; mode: string; by: string; note: string; created: number; paidBy: { name: string; amount: number }[]; split: { name: string; value: number | null; owes: number }[] }[];
  settlements: { id: string; date: string; from: string; to: string; amount: number; by: string; created: number }[];
  toSettle: { from: string; to: string; amount: number }[];
}

const CAT_ICON: Record<string, LucideIcon> = { food: Utensils, stay: BedDouble, transport: Car, activities: Ticket, shopping: ShoppingBag, other: Receipt };
const CatIcon = ({ category, className }: { category: string; className?: string }) => { const I = CAT_ICON[category] ?? Receipt; return <I aria-hidden className={className} />; };
const stamp = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
/** What was typed for one person in an expense, in words. Nothing for an equal split. */
const typed = (mode: string, v: number | null) => (v === null ? "" : mode === "percent" ? `${v}%` : mode === "shares" ? `${v} share${v === 1 ? "" : "s"}` : "");
const initials = (n: string) => n.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

const Card = ({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn("rounded-xl border border-line bg-surface", className)}>
    <header className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
      <h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h4>
      {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
    </header>
    {children}
  </section>
);
const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-3.5 py-4 text-center text-sm text-muted-foreground">{children}</p>;
const Stat = ({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) => (
  <div className="rounded-xl border border-line bg-surface px-3.5 py-3">
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className={cn("mt-0.5 text-lg font-bold tabular-nums", tone === "good" && "text-good", tone === "bad" && "text-bad")}>{value}</div>
  </div>
);

interface UserInfo {
  role: "admin" | "editor" | null; owner: boolean; viewerIsOwner: boolean;
  id: string; name: string | null; email: string | null; image: string | null; createdAt: string; providers: string[];
  saved: { id: string; from: string; days: number; savedAt: number | null }[]; savedTotal: number; editedPlans: number; lastSync: number | null;
  reminders: { kind: "trip" | "fare"; destId: string; fromId: string; month: number | null; threshold: number | null; startDate: string | null }[];
  shares: { id: string; destId: string; fromId: string; days: number; created: number }[];
  polls: { id: string; title: string; created: number }[];
  splits: { id: string; title: string; updated: number }[];
  hubs: { id: string; title: string; voters: number; updated: number }[];
  tipsFrom: string | null; bookings: number;
}
const PROVIDER: Record<string, string> = { google: "Google" };

/** Everything about one person: how they signed in, and everything they have saved or made. */
function UserDetail({ id, onRole }: { id: string; onRole?: (role: "admin" | "editor" | null) => void }) {
  const [d, setD] = useState<UserInfo | null | "error">(null);
  const [askRole, setAskRole] = useState<false | "admin" | "editor" | "none">(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    fetch(`/api/admin/data?section=users&id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setD("error"));
  }, [id]);
  if (d === null) return <div className="grid gap-3 p-3 sm:grid-cols-3"><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  if (d === "error") return <p className="p-4 text-sm text-muted-foreground">Couldn&apos;t load this person.</p>;
  const list = <T,>(items: T[], row: (x: T, i: number) => React.ReactNode, none: string) => (items.length ? <ul className="divide-y divide-line">{items.map((x, i) => <li key={i} className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm">{row(x, i)}</li>)}</ul> : <Empty>{none}</Empty>);
  const sub = (t: string) => <span className="shrink-0 text-xs text-muted-foreground">{t}</span>;

  // promote to editor or take editor access away; shows at once and goes back if the server refuses
  const setRole = async (next: "admin" | "editor" | null) => {
    if (!d.email) return;
    const before = d.role;
    setD({ ...d, role: next });
    onRole?.(next);
    setSaving(true);
    try {
      // demoting an admin to editor = remove, then add as editor; everything else is one call
      const call = (n: "admin" | "editor" | null) => fetch(n ? "/api/admin/team" : `/api/admin/team?email=${encodeURIComponent(d.email!)}`, n ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: d.email, role: n }) } : { method: "DELETE" });
      let r = await call(before === "admin" && next === "editor" ? null : next);
      if (r.ok && before === "admin" && next === "editor") r = await call("editor");
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || "Couldn't change the role");
      toast(next === "admin" ? `${d.name || d.email} is now an admin` : next ? `${d.name || d.email} is now an editor` : `${d.name || d.email} is a regular user again`);
    } catch (e) {
      setD({ ...d, role: before });
      onRole?.(before);
      toast(e instanceof Error ? e.message : "Couldn't change the role");
    } finally { setSaving(false); setAskRole(false); }
  };
  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
        <span className="min-w-0 flex-1 basis-56">
          <b className="block text-sm">Role: {d.role === "admin" ? (d.owner ? "Owner" : "Admin") : d.role === "editor" ? "Editor" : "Regular user"}</b>
          <span className="block text-xs text-muted-foreground">{d.owner ? "Owners are set on the server (ADMIN_EMAILS) and can't be changed here." : d.role === "admin" ? "Can use every admin tool." : d.role === "editor" ? "Can edit destinations, cities and vibes. You approve each change." : "Can plan trips and use the app."}</span>
        </span>
        {!d.owner && d.email && (
          <span className="flex flex-wrap gap-2">
            {d.role !== "admin" && d.role !== "editor" && <Button type="button" size="sm" disabled={saving} onClick={() => setAskRole("editor")}>Make editor</Button>}
            {d.role === "editor" && <Button type="button" variant="destructive" size="sm" disabled={saving} onClick={() => setAskRole("none")}>Remove editor access</Button>}
            {d.viewerIsOwner && d.role !== "admin" && <Button type="button" variant={d.role === "editor" ? "default" : "outline"} size="sm" disabled={saving} onClick={() => setAskRole("admin")}>Make admin</Button>}
            {d.viewerIsOwner && d.role === "admin" && <Button type="button" size="sm" disabled={saving} onClick={() => setAskRole("editor")}>Make editor instead</Button>}
            {d.viewerIsOwner && d.role === "admin" && <Button type="button" variant="destructive" size="sm" disabled={saving} onClick={() => setAskRole("none")}>Remove admin access</Button>}
          </span>
        )}
        {!d.owner && d.role === "admin" && !d.viewerIsOwner && <span className="text-xs text-muted-foreground">Only an owner can change an admin.</span>}
      </div>
      <ConfirmDialog open={!!askRole} busy={saving} danger={askRole === "none"} confirmLabel={askRole === "admin" ? "Make admin" : askRole === "editor" ? "Make editor" : "Remove access"}
        title={askRole === "admin" ? "Make this person an admin?" : askRole === "editor" ? "Make this person an editor?" : d.role === "admin" ? "Remove admin access?" : "Remove editor access?"}
        text={askRole === "admin" ? `${d.name || d.email} will be able to use every admin tool, including seeing users and their data and managing editors. They need to sign in with ${d.email}.` : askRole === "editor" ? `${d.name || d.email} will be able to edit destinations, cities and vibes, and you approve each change.` : `${d.name || d.email} will lose their ${d.role} access and become a regular user. Changes an editor already sent stay in the review list.`}
        onConfirm={() => setRole(askRole === "admin" ? "admin" : askRole === "editor" ? "editor" : null)} onCancel={() => setAskRole(false)} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Joined" value={new Date(d.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} />
        <Stat label="Signed in with" value={d.providers.length ? d.providers.map((p) => PROVIDER[p] ?? p).join(", ") : "Unknown"} />
        <Stat label="Saved trips" value={String(d.savedTotal)} />
        <Stat label="Last synced" value={d.lastSync ? day(d.lastSync) : "Never"} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Saved trips" aside={d.savedTotal > d.saved.length ? `latest ${d.saved.length} of ${d.savedTotal}` : String(d.savedTotal)}>
          {list(d.saved, (s) => <><b className="min-w-0 truncate font-medium">{dest(s.id)}</b>{sub(`from ${city(s.from)} · ${s.days} days${s.savedAt ? " · " + day(Math.floor(s.savedAt / 1000)) : ""}`)}</>, "Nothing saved.")}
        </Card>
        <Card title="Reminders and fare alerts" aside={String(d.reminders.length)}>
          {list(d.reminders, (r) => <><b className="min-w-0 truncate font-medium">{r.kind === "trip" ? `${dest(r.destId)} trip reminder` : `${city(r.fromId)} to ${dest(r.destId)}`}</b>{sub(r.kind === "trip" ? (r.startDate ?? "") : `${r.month ? MONTHS[r.month - 1] : ""} · below ${fmt(r.threshold ?? 0)}`)}</>, "None.")}
        </Card>
        <Card title="Shared links" aside={String(d.shares.length)}>
          {list(d.shares, (s) => <><b className="min-w-0 truncate font-medium">{dest(s.destId)} · {s.days} days</b>{sub(`from ${city(s.fromId)} · ${day(s.created)}`)}</>, "None.")}
        </Card>
        <Card title="Polls made" aside={String(d.polls.length)}>
          {list(d.polls, (p) => <><b className="min-w-0 truncate font-medium">{p.title}</b>{sub(day(p.created))}</>, "None.")}
        </Card>
        <Card title="Group trips" aside={String(d.hubs.length)}>
          {list(d.hubs, (h) => <><b className="min-w-0 truncate font-medium">{h.title}</b>{sub(`${h.voters} voted · ${day(h.updated)}`)}</>, "None.")}
        </Card>
        <Card title="Split sheets owned" aside={String(d.splits.length)}>
          {list(d.splits, (s) => <><b className="min-w-0 truncate font-medium">{s.title}</b>{sub(`updated ${day(s.updated)}`)}</>, "None.")}
        </Card>
      </div>
      <p className="px-1 text-xs text-muted-foreground">{d.editedPlans} edited itinerar{d.editedPlans === 1 ? "y" : "ies"} · {d.bookings} booking{d.bookings === 1 ? "" : "s"} saved · price-drop tips {d.tipsFrom ? `on, flying from ${city(d.tipsFrom)}` : "off"}.</p>
    </div>
  );
}

interface HubInfo {
  id: string; title: string; organiser: string; organiserName: string | null; from: string; mode: "single" | "multi"; created: number; updated: number;
  locked: { dest?: string; date?: string }; packId: string | null; splitId: string | null;
  dests: { id: string; n: number; names: string[] }[];
  dates: { id: string; n: number; names: string[]; start: string; end: string }[];
  people: { name: string; dests: string[]; dates: string[]; at: number }[];
}
const span = (a: string, b: string) => { const f = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }); return a === b ? f(a) : `${f(a)} to ${f(b)} ${b.slice(0, 4)}`; };

/** One group trip: the options and their votes, who voted for what, and what the organiser locked in. */
function HubDetail({ id }: { id: string }) {
  const [d, setD] = useState<HubInfo | null | "error">(null);
  useEffect(() => {
    fetch(`/api/admin/data?section=hubs&id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setD("error"));
  }, [id]);
  if (d === null) return <div className="grid gap-3 p-3 sm:grid-cols-3"><Skeleton className="h-20" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>;
  if (d === "error") return <p className="p-4 text-sm text-muted-foreground">Couldn&apos;t load this trip.</p>;
  const lockedDate = d.dates.find((x) => x.id === d.locked.date);
  const maxD = Math.max(1, ...d.dests.map((x) => x.n)), maxT = Math.max(1, ...d.dates.map((x) => x.n));
  const bar = (n: number, max: number) => <span aria-hidden className="block h-1.5 rounded-full bg-surface-2"><span className="block h-full rounded-full bg-primary" style={{ width: `${(n / max) * 100}%` }} /></span>;
  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Organiser" value={d.organiser} />
        <Stat label="Starting from" value={city(d.from)} />
        <Stat label="Voting" value={d.mode === "single" ? "One choice each" : "Pick several"} />
        <Stat label="People voted" value={String(d.people.length)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Place" value={d.locked.dest ? dest(d.locked.dest) : "Not locked"} tone={d.locked.dest ? "good" : undefined} />
        <Stat label="Dates" value={lockedDate ? span(lockedDate.start, lockedDate.end) : d.dates.length ? "Not locked" : "None offered"} tone={lockedDate ? "good" : undefined} />
        <Stat label="Packing list" value={d.packId ? "Started" : "Not yet"} tone={d.packId ? "good" : undefined} />
        <Stat label="Cost sheet" value={d.splitId ? "Started" : "Not yet"} tone={d.splitId ? "good" : undefined} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Places" aside={`${d.dests.length} options`}>
          <ul className="divide-y divide-line">
            {d.dests.map((x) => <li key={x.id} className="space-y-1 px-3.5 py-2.5"><div className="flex items-center justify-between gap-3"><b className="font-medium">{dest(x.id)}{d.locked.dest === x.id ? " (locked)" : ""}</b><span className="text-xs text-muted-foreground tabular-nums">{x.n} vote{x.n === 1 ? "" : "s"}</span></div>{bar(x.n, maxD)}</li>)}
          </ul>
        </Card>
        <Card title="Dates" aside={`${d.dates.length} options`}>
          {d.dates.length ? (
            <ul className="divide-y divide-line">
              {d.dates.map((x) => <li key={x.id} className="space-y-1 px-3.5 py-2.5"><div className="flex items-center justify-between gap-3"><b className="font-medium">{span(x.start, x.end)}{d.locked.date === x.id ? " (locked)" : ""}</b><span className="text-xs text-muted-foreground tabular-nums">{x.n} vote{x.n === 1 ? "" : "s"}</span></div>{bar(x.n, maxT)}</li>)}
            </ul>
          ) : <Empty>No dates were offered.</Empty>}
        </Card>
      </div>
      <Card title="Who voted" aside={String(d.people.length)}>
        {d.people.length ? (
          <ul className="divide-y divide-line">
            {d.people.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{initials(p.name)}</span>
                <b className="font-medium">{p.name}</b>
                <span className="min-w-0 flex-1 text-xs text-muted-foreground">{[...p.dests.map(dest), ...p.dates.map((id) => { const t = d.dates.find((x) => x.id === id); return t ? span(t.start, t.end) : id; })].join(", ") || "No picks"}</span>
                <span className="text-xs text-muted-foreground">{day(p.at)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Nobody has voted yet.</Empty>}
      </Card>
      <p className="px-1 text-xs text-muted-foreground">Started {day(d.created)} · last changed {day(d.updated)}. Voter names are whatever each person typed.</p>
    </div>
  );
}

interface PollInfo { id: string; title: string; multiple: boolean; created: number; closes: number | null; creator: string; options: { id: string; from: string; days: number; votes: number }[]; voters: { name: string; picks: string[]; updated: number }[] }

/** One poll: each trip with its votes, and who voted for what. */
function PollDetail({ id }: { id: string }) {
  const [d, setD] = useState<PollInfo | null | "error">(null);
  useEffect(() => {
    fetch(`/api/admin/data?section=polls&id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setD("error"));
  }, [id]);
  if (d === null) return <div className="grid gap-3 p-3 sm:grid-cols-2"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>;
  if (d === "error") return <p className="p-4 text-sm text-muted-foreground">Couldn&apos;t load this poll.</p>;
  const max = Math.max(1, ...d.options.map((o) => o.votes));
  const name = (k: string) => { const o = d.options.find((x) => x.id === k); return o ? dest(o.id) : k; };
  return (
    <div className="grid gap-3 p-3 text-sm lg:grid-cols-2">
      <Card title="Trips and votes" aside={d.multiple ? "tick several" : "one choice"}>
        <ul className="divide-y divide-line">
          {[...d.options].sort((a, b) => b.votes - a.votes).map((o) => (
            <li key={o.id} className="space-y-1 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-3"><b className="font-medium">{dest(o.id)}</b><span className="text-xs text-muted-foreground tabular-nums">{o.votes} vote{o.votes === 1 ? "" : "s"}</span></div>
              <span className="block text-xs text-muted-foreground">from {city(o.from)} · {o.days} days</span>
              <span aria-hidden className="block h-1.5 rounded-full bg-surface-2"><span className="block h-full rounded-full bg-primary" style={{ width: `${(o.votes / max) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Who voted" aside={String(d.voters.length)}>
        {d.voters.length ? (
          <ul className="divide-y divide-line">
            {d.voters.map((v, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{initials(v.name)}</span>
                <b className="font-medium">{v.name}</b>
                <span className="min-w-0 flex-1 text-xs text-muted-foreground">{v.picks.map(name).join(", ") || "No picks"}</span>
                <span className="text-xs text-muted-foreground">{day(v.updated)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>Nobody has voted yet.</Empty>}
      </Card>
    </div>
  );
}

/** One row as a card: an icon, a title with detail lines, status chips, and optional open / expand / delete. Used by polls, shared links and reminders. */
function RowCard({ icon: Icon, title, lines, chips, link, onDelete, busy, label, expanded, onToggle, detail }: {
  icon: LucideIcon; title: string; lines: React.ReactNode[]; chips: { t: React.ReactNode; tone?: "good" | "bad" | "warn" }[];
  link?: string; onDelete: () => void; busy: boolean; label: string; expanded?: boolean; onToggle?: () => void; detail?: React.ReactNode;
}) {
  const tone = { good: "border-good/40 text-good", bad: "border-bad/40 text-bad", warn: "border-primary/40 text-primary" };
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
      <span className="min-w-0 flex-1 basis-40">
        <b className="block text-sm font-semibold break-words sm:truncate">{title}</b>
        {lines.map((l, i) => <span key={i} className="block text-xs break-words text-muted-foreground sm:truncate">{l}</span>)}
      </span>
      <span className="flex shrink-0 flex-wrap items-center gap-1.5 max-sm:order-last max-sm:w-full max-sm:pl-[52px] sm:max-w-[320px] sm:justify-end">
        {chips.map((c, i) => <span key={i} className={cn("rounded-full border px-2 py-0.5 text-[11px]", c.tone ? tone[c.tone] : "border-line text-muted-foreground")}>{c.t}</span>)}
      </span>
      {onToggle && <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />}
    </>
  );
  return (
    <li className={cn("overflow-hidden rounded-xl border bg-surface-2/30 transition-colors", expanded ? "border-primary/60 shadow-md" : "border-line")}>
      <div className={cn("flex items-center gap-3 px-4 py-3.5", expanded ? "bg-primary/10" : "hover:bg-surface-2/60")}>
        {onToggle ? <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 text-left">{body}</button> : <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">{body}</div>}
        {link && <a href={link} target="_blank" rel="noopener" aria-label="Open" className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary"><ExternalLink className="size-4" /></a>}
        <button type="button" onClick={onDelete} disabled={busy} aria-label={`Delete ${label}`} className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-bad/10 hover:text-bad disabled:opacity-50">{busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</button>
      </div>
      {expanded && detail && <div className="border-t border-primary/30 bg-background/40">{detail}</div>}
    </li>
  );
}

/** Everything inside one split sheet: numbers at a glance, people and balances, who pays whom, every expense and payment. */
function SplitDetail({ id }: { id: string }) {
  const [d, setD] = useState<SplitInfo | null | "error">(null);
  useEffect(() => {
    fetch(`/api/admin/data?section=splits&id=${id}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(setD).catch(() => setD("error"));
  }, [id]);
  if (d === null) return <div className="grid gap-3 p-3 sm:grid-cols-4"><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-16" /><Skeleton className="h-40 sm:col-span-4" /></div>;
  if (d === "error") return <p className="p-4 text-sm text-muted-foreground">Couldn't load this sheet.</p>;

  const owed = d.members.reduce((t, m) => t + Math.max(0, m.net), 0);
  const maxNet = Math.max(1, ...d.members.map((m) => Math.abs(m.net)));
  const maxCat = Math.max(1, ...d.byCategory.map((c) => c.amount));
  return (
    <div className="space-y-3 p-3 text-sm">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total spent" value={fmt(d.total)} />
        <Stat label="Expenses" value={`${d.expenses.length}`} />
        <Stat label="People" value={`${d.members.length}`} />
        <Stat label="Still owed" value={owed > 0 ? fmt(owed) : "All settled"} tone={owed > 0 ? "bad" : "good"} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="People and balances" aside={`${d.members.filter((m) => m.joined).length} joined`}>
          {d.members.length ? (
            <ul className="divide-y divide-line">
              {d.members.map((m, i) => (
                <li key={i} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{initials(m.name)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <b className="truncate font-medium">{m.name}</b>
                      <span className="rounded-full border border-line px-1.5 text-[10px] text-muted-foreground">{m.owner ? "Owner" : m.joined ? "Joined" : m.invited ? "Invited" : "Name only"}</span>
                    </div>
                    {(m.email || m.invited) && <div className="truncate text-xs text-muted-foreground">{m.email ?? `Invited: ${m.invited}, has not opened the link yet`}</div>}
                    <div className="text-xs text-muted-foreground">Paid {fmt(m.paid)} · Share {fmt(m.owed)}</div>
                    <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="flex w-1/2 justify-end">{m.net < 0 && <div className="h-full rounded-l-full bg-bad" style={{ width: `${(-m.net / maxNet) * 100}%` }} />}</div>
                      <div className="flex w-1/2">{m.net > 0 && <div className="h-full rounded-r-full bg-good" style={{ width: `${(m.net / maxNet) * 100}%` }} />}</div>
                    </div>
                  </div>
                  <b className={cn("shrink-0 text-right text-xs tabular-nums", m.net > 0 ? "text-good" : m.net < 0 ? "text-bad" : "text-muted-foreground")}>
                    {m.net > 0 ? `Gets ${fmt(m.net)}` : m.net < 0 ? `Owes ${fmt(-m.net)}` : "Settled"}
                  </b>
                </li>
              ))}
            </ul>
          ) : <Empty>No people.</Empty>}
        </Card>

        <div className="space-y-3">
          <Card title="Who pays whom" aside={d.toSettle.length ? `${d.toSettle.length} transfer${d.toSettle.length === 1 ? "" : "s"}` : undefined}>
            {d.toSettle.length ? (
              <ul className="divide-y divide-line">
                {d.toSettle.map((t, i) => (
                  <li key={i} className="flex items-center gap-2 px-3.5 py-2.5">
                    <b className="min-w-0 truncate font-medium">{t.from}</b>
                    <span className="text-muted-foreground">→</span>
                    <b className="min-w-0 flex-1 truncate font-medium">{t.to}</b>
                    <b className="shrink-0 tabular-nums">{fmt(t.amount)}</b>
                  </li>
                ))}
              </ul>
            ) : <Empty>Nobody owes anything.</Empty>}
          </Card>
          <Card title="Spending by category">
            {d.byCategory.length ? (
              <ul className="space-y-2 px-3.5 py-3">
                {d.byCategory.map((c) => (
                  <li key={c.category}>
                    <div className="flex justify-between text-xs"><span className="inline-flex items-center gap-1.5 capitalize"><CatIcon category={c.category} className="size-3.5 text-muted-foreground" /> {c.category}</span><b className="tabular-nums">{fmt(c.amount)}</b></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-primary" style={{ width: `${(c.amount / maxCat) * 100}%` }} /></div>
                  </li>
                ))}
              </ul>
            ) : <Empty>No spending yet.</Empty>}
          </Card>
        </div>
      </div>

      <Card title="Expenses" aside={`${d.expenses.length}`}>
        {d.expenses.length ? (
          <ul className="max-h-[28rem] divide-y divide-line overflow-y-auto">
            {d.expenses.map((e) => (
              <li key={e.id} className="flex items-start gap-3 px-3.5 py-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted-foreground" title={e.category}><CatIcon category={e.category} className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="min-w-0 break-words font-medium">{e.title}</b>
                    <b className="shrink-0 tabular-nums">{fmt(e.amount)}</b>
                  </div>
                  <div className="text-xs text-muted-foreground">{e.date} · Added by {e.by || "unknown"} on {stamp(e.created)}</div>
                  <dl className="mt-2 grid gap-x-4 gap-y-2 rounded-lg bg-surface-2/60 p-2.5 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="mb-0.5 font-semibold text-muted-foreground">Paid by</dt>
                      {e.paidBy.map((p, i) => <dd key={i} className="flex justify-between gap-2"><span>{p.name}</span><b className="tabular-nums">{fmt(p.amount)}</b></dd>)}
                    </div>
                    <div>
                      <dt className="mb-0.5 font-semibold text-muted-foreground"><span className="capitalize">{e.mode}</span> split</dt>
                      {e.split.map((s, i) => <dd key={i} className="flex justify-between gap-2"><span>{s.name}{typed(e.mode, s.value) && <span className="text-muted-foreground"> · {typed(e.mode, s.value)}</span>}</span><b className="tabular-nums">{fmt(s.owes)}</b></dd>)}
                    </div>
                  </dl>
                  {e.note && <div className="mt-1 rounded-md bg-surface-2 px-2 py-1 text-xs">{e.note}</div>}
                </div>
              </li>
            ))}
          </ul>
        ) : <Empty>No expenses yet.</Empty>}
      </Card>

      <Card title="Payments between people" aside={`${d.settlements.length}`}>
        {d.settlements.length ? (
          <ul className="divide-y divide-line">
            {d.settlements.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 px-3.5 py-2.5">
                <span><b className="font-medium">{s.from}</b> <span className="text-muted-foreground">paid</span> <b className="font-medium">{s.to}</b> <b className="tabular-nums">{fmt(s.amount)}</b></span>
                <span className="text-xs text-muted-foreground">{s.date} · recorded by {s.by || "unknown"} on {stamp(s.created)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>No payments recorded.</Empty>}
      </Card>

      <Card title="Sheet info">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 px-3.5 py-3 text-xs">
          <dt className="text-muted-foreground">Sheet ID</dt>
          <dd className="font-mono">{d.id} <span className="font-sans text-muted-foreground">(link ends in /split/{d.id})</span></dd>
          <dt className="text-muted-foreground">Owner</dt><dd>{d.owner}</dd>
          <dt className="text-muted-foreground">Created</dt><dd>{stamp(d.created)}</dd>
          <dt className="text-muted-foreground">Last changed</dt><dd>{stamp(d.updated)} · changed {Math.max(0, d.rev - 1)} time{d.rev === 2 ? "" : "s"} since it was made</dd>
        </dl>
      </Card>
    </div>
  );
}

/** A list of what people have created (users, polls, share links, reminders, split sheets), with search and delete. */
export function DataSectionView({ section }: { section: DataSection }) {
  const cfg = CONFIG[section];
  const [rows, setRows] = useState<Row[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [q, setQ] = useState("");
  const [dq, setDq] = useState(""); // the search the list is actually asking for (typing waits a moment)
  const [fetching, setFetching] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<Row | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const more = section === "splits" || section === "users" || section === "hubs" || section === "polls" || section === "shares" || section === "reminders";
  const toggle = (r: Row) => setOpen((o) => (o === r.id ? null : r.id));
  const moreBtn = (r: Row, size: string) => more ? (
    <button type="button" onClick={() => toggle(r)} aria-expanded={open === r.id} aria-label={open === r.id ? "Hide details" : "Show details"} className={cn("grid place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary", size)}>
      <ChevronDown className={cn("size-4 transition-transform", open === r.id && "rotate-180")} />
    </button>
  ) : null;

  // typing in the search waits 300 ms, then asks the server for page 1 of the matches
  useEffect(() => {
    const t = setTimeout(() => { const v = q.trim(); if (v !== dq) { setDq(v); setPage(1); } }, 300);
    return () => clearTimeout(t);
  }, [q, dq]);

  // one page at a time: the database does the paging and the search, so a long list stays quick
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    setFetching(true);
    fetch(`/api/admin/data?section=${section}&page=${page}&size=${size}&q=${encodeURIComponent(dq)}`)
      .then((r) => (r.ok ? r.json() : { rows: [], total: 0 }))
      .then((d) => {
        if (mine !== seq.current) return; // an older answer arriving late
        const t = Number(d.total ?? 0);
        const last = Math.max(1, Math.ceil(t / size));
        if (page > last) return void setPage(last); // the page no longer exists (rows were deleted): go to the last one
        setRows(d.rows ?? []);
        setTotal(t);
      })
      .catch(() => { if (mine === seq.current) setRows((r) => r ?? []); })
      .finally(() => { if (mine === seq.current) setFetching(false); });
  }, [section, page, size, dq, nonce]);

  const remove = async (r: Row) => {
    setBusy(r.id);
    try {
      const res = await fetch(`/api/admin/data?section=${section}&id=${encodeURIComponent(r.id)}`, { method: "DELETE" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return void toast(j.error || "Couldn't delete");
      setRows((l) => (l ?? []).filter((x) => x.id !== r.id)); // gone from the screen at once
      setTotal((t) => Math.max(0, t - 1));
      setNonce((n) => n + 1); // then the page is topped up from the server
      toast("Deleted");
    } finally { setBusy(null); setAsking(null); }
  };

  /** Every row that matches the search (up to 5000), not just this page. */
  const exportXlsx = async () => {
    try {
      const r = await fetch(`/api/admin/data?section=${section}&export=1&q=${encodeURIComponent(dq)}`);
      if (!r.ok) throw new Error();
      const all = ((await r.json()).rows ?? []) as Row[];
      const cells = all.map((row) => cfg.cols.map((c) => { const v = c.cell(row); return typeof v === "string" ? v : ""; }));
      downloadXlsx(`pocketways-${section}-${new Date().toISOString().slice(0, 10)}.xlsx`, [{
        name: cfg.noun ? cfg.noun[0].toUpperCase() + cfg.noun.slice(1) + "s" : "Export",
        title: `Pocketways: ${cfg.noun}s`,
        note: `${all.length} ${cfg.noun}${all.length === 1 ? "" : "s"}${dq ? ` matching "${dq}"` : ""}, exported ${new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}.`,
        columns: cfg.cols.map((c, i) => ({ h: c.h, w: Math.min(50, Math.max(c.h.length + 4, 12, ...cells.slice(0, 200).map((r) => r[i].length + 2))) })),
        rows: cells,
      }]);
    } catch { toast("Couldn't export the list"); }
  };

  const shown = rows ?? [];
  if (rows === null) return <div className="space-y-2 rounded-xl border border-line bg-surface p-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>;
  const Icon = ICON[section];
  return (
    <div className={cn("rounded-xl border border-line bg-surface transition-opacity", fetching && "opacity-70")} aria-busy={fetching}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`Search ${cfg.noun}s`}
            className="h-10 w-full rounded-lg border border-line bg-surface-2 pr-3 pl-9 text-sm outline-none focus:border-primary" />
        </div>
        <span className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums">{total} {cfg.noun}{total === 1 ? "" : "s"}{dq ? " match" + (total === 1 ? "es" : "") : ""}</span>
          <Button type="button" variant="outline" size="sm" onClick={exportXlsx} disabled={!total}><Download /> Export Excel</Button>
        </span>
      </div>
      {!shown.length ? (
        <EmptyState icon={Icon} title={dq ? "Nothing matches that search" : cfg.empty} text={dq ? "Try a different word." : undefined} />
      ) : section === "polls" ? (
        <ul className="space-y-2.5 p-3">
          {shown.map((r) => {
            const closes = r.closes ? Number(r.closes) : null, created = Number(r.created);
            const ended = (closes !== null && closes * 1000 < Date.now()) || created * 1000 + 60 * 864e5 < Date.now();
            return (
              <RowCard key={r.id} icon={Vote} title={String(r.title)} label="poll" busy={busy === r.id} onDelete={() => setAsking(r)} link={`/poll/${r.id}`}
                lines={[`Made by ${r.creator ?? "Guest"} · ${day(created)}`, ended ? (closes ? `Ended ${day(closes)}` : "Expired") : closes ? `Open until ${day(closes)}` : "Open for up to 60 days"]}
                chips={[{ t: <><b className="text-foreground tabular-nums">{String(r.votes)}</b> votes</> }, { t: <><b className="text-foreground tabular-nums">{String(r.trips)}</b> trips</> }, { t: r.multiple ? "tick several" : "one choice" }, ended ? { t: "ended" } : { t: "open", tone: "good" }]}
                expanded={open === r.id} onToggle={() => toggle(r)} detail={<PollDetail id={r.id} />} />
            );
          })}
        </ul>
      ) : section === "shares" ? (
        <ul className="space-y-2.5 p-3">
          {shown.map((r) => (
            <RowCard key={r.id} icon={Link2} title={`${dest(r.destId)} · ${r.days} days`} label="link" busy={busy === r.id} onDelete={() => setAsking(r)} link={`/t/${r.id}`}
              lines={[`Shared by ${r.email ?? "Deleted user"}`, `From ${city(r.fromId)} · ${MONTHS[Number(r.month ?? 1) - 1] ?? ""} · ${day(Number(r.created))}`]}
              chips={[{ t: `${r.travelers} traveller${Number(r.travelers) === 1 ? "" : "s"}` }, { t: String(r.stay ?? "budget") }]} />
          ))}
        </ul>
      ) : section === "reminders" ? (
        <ul className="space-y-2.5 p-3">
          {shown.map((r) => {
            const trip = r.kind === "trip";
            return (
              <RowCard key={r.id} icon={trip ? BellRing : TrendingDown} title={trip ? `${dest(r.destId)} trip reminder` : `Fare alert: ${city(r.fromId)} to ${dest(r.destId)}`} label="reminder" busy={busy === r.id} onDelete={() => setAsking(r)}
                lines={[`For ${r.email ?? "Deleted user"}`, trip ? `Starts ${r.startDate ?? ""} · ${r.days ?? ""} days` : `${MONTHS[Number(r.month ?? 1) - 1] ?? ""} · email when below ${fmt(Number(r.threshold ?? 0))}`, `Set ${day(Number(r.created))}`]}
                chips={[{ t: trip ? "trip reminder" : "fare alert", tone: "warn" }, Number(r.emails) > 0 ? { t: `${r.emails} email${Number(r.emails) === 1 ? "" : "s"} sent`, tone: "good" } : { t: "nothing sent yet" }]} />
            );
          })}
        </ul>
      ) : section === "hubs" ? (
        <ul className="space-y-2.5 p-3">
          {shown.map((r) => {
            return (
              <li key={r.id} className={cn("overflow-hidden rounded-xl border bg-surface-2/30 transition-colors", open === r.id ? "border-primary/60 shadow-md" : "border-line")}>
                <div className={cn("flex items-center gap-3 px-4 py-3.5", open === r.id ? "bg-primary/10" : "hover:bg-surface-2/60")}>
                  <button type="button" onClick={() => toggle(r)} aria-expanded={open === r.id} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 text-left">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Users className="size-5" /></span>
                    <span className="min-w-0 flex-1 basis-40">
                      <b className="block text-sm font-semibold break-words sm:truncate">{String(r.title)}</b>
                      <span className="block text-xs break-words text-muted-foreground sm:truncate">{String(r.email)} · from {city(r.from)} · {r.place ? dest(r.place) : `${r.options} places to vote on`}</span>
                      <span className="block text-xs text-muted-foreground">Updated {day(Number(r.updated))}{r.start ? ` · ${day(Date.parse(String(r.start)) / 1000)} to ${day(Date.parse(String(r.end)) / 1000)}` : ""}</span>
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center gap-1.5 max-sm:order-last max-sm:w-full max-sm:pl-[52px] sm:justify-end">
                      <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-foreground"><b className="text-foreground tabular-nums">{String(r.voters)}</b> voted</span>
                      <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-foreground">{r.mode === "single" ? "one choice" : "pick several"}</span>
                      <span className={cn("rounded-full border px-2 py-0.5 text-[11px]", r.place ? "border-good/40 text-good" : "border-line text-muted-foreground")}>{r.place ? "place locked" : "deciding"}</span>
                      {r.pack ? <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-foreground">packing</span> : null}
                      {r.split ? <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-foreground">costs</span> : null}
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === r.id && "rotate-180")} />
                  </button>
                  <a href={`/hub/${r.id}`} target="_blank" rel="noopener" aria-label="Open the trip page" className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary"><ExternalLink className="size-4" /></a>
                  <button type="button" onClick={() => setAsking(r)} disabled={busy === r.id} aria-label="Delete group trip" className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-bad/10 hover:text-bad disabled:opacity-50">
                    {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
                {open === r.id && <div className="border-t border-primary/30 bg-background/40"><HubDetail id={r.id} /></div>}
              </li>
            );
          })}
        </ul>
      ) : section === "users" ? (
        <ul className="space-y-2.5 p-3">
          {shown.map((r) => {
            const chips: [string, number][] = [["saved", Number(r.saved)], ["reminders", Number(r.reminders)], ["links", Number(r.shares)], ["polls", Number(r.polls)], ["group trips", Number(r.hubs)], ["split sheets", Number(r.splits)]];
            const active = chips.filter(([, n]) => n > 0);
            return (
              <li key={r.id} className={cn("overflow-hidden rounded-xl border bg-surface-2/30 transition-colors", open === r.id ? "border-primary/60 shadow-md" : "border-line")}>
                <div className={cn("flex items-center gap-3 px-4 py-3.5", open === r.id ? "bg-primary/10" : "hover:bg-surface-2/60")}>
                  <button type="button" onClick={() => toggle(r)} aria-expanded={open === r.id} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 text-left">
                    {r.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={String(r.image)} alt="" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-full object-cover" /> : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">{initials(String(r.name || r.email || "?"))}</span>}
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="flex items-center gap-1.5"><b className="truncate text-sm font-semibold">{String(r.name || "No name")}</b>{r.role ? <span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 text-[10px] font-semibold text-primary capitalize">{String(r.role)}</span> : null}</span>
                      <span className="block text-xs break-words text-muted-foreground sm:truncate">{String(r.email ?? "")}</span>
                      <span className="block text-xs text-muted-foreground">Joined {new Date(String(r.createdAt)).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                    </span>
                    <span className="flex shrink-0 flex-wrap items-center gap-1.5 max-sm:order-last max-sm:w-full max-sm:pl-[52px] sm:max-w-[330px] sm:justify-end">
                      {active.length ? active.map(([l, n]) => <span key={l} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-foreground"><b className="text-foreground tabular-nums">{n}</b> {l}</span>) : <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted-foreground">No activity yet</span>}
                      {Number(r.tips) > 0 && <span className="rounded-full border border-good/40 px-2 py-0.5 text-[11px] text-good">tips on</span>}
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === r.id && "rotate-180")} />
                  </button>
                  <button type="button" onClick={() => setAsking(r)} disabled={busy === r.id} aria-label="Delete user" className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-bad/10 hover:text-bad disabled:opacity-50">
                    {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
                {open === r.id && <div className="border-t border-primary/30 bg-background/40"><UserDetail id={r.id} onRole={(role) => setRows((l) => (l ?? []).map((x) => (x.id === r.id ? { ...x, role } : x)))} /></div>}
              </li>
            );
          })}
        </ul>
      ) : more ? (
        <ul className="space-y-2.5 p-3">
          {shown.map((r) => {
            const owing = Number(r.unsettled), n = Number(r.expenses);
            const status = !n ? { t: "No expenses", c: "border-line text-muted-foreground" } : owing > 0 ? { t: `${fmt(owing)} owed`, c: "border-bad/40 text-bad" } : { t: "All settled", c: "border-good/40 text-good" };
            return (
              <li key={r.id} className={cn("overflow-hidden rounded-xl border bg-surface-2/30 transition-colors", open === r.id ? "border-primary/60 shadow-md" : "border-line")}>
                <div className={cn("flex items-center gap-3 px-4 py-3.5", open === r.id ? "bg-primary/10" : "hover:bg-surface-2/60")}>
                  <button type="button" onClick={() => toggle(r)} aria-expanded={open === r.id} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 text-left">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Receipt className="size-5" /></span>
                    <span className="min-w-0 flex-1 basis-40">
                      <b className="block text-sm font-semibold break-words sm:truncate">{String(r.title)}</b>
                      <span className="block text-xs break-words text-muted-foreground sm:truncate">{String(r.email ?? "Deleted user")} · {String(r.members)} {Number(r.members) === 1 ? "person" : "people"} · {n} expense{n === 1 ? "" : "s"}{Number(r.settlements) ? ` · ${r.settlements} payment${Number(r.settlements) === 1 ? "" : "s"}` : ""}</span>
                      <span className="block text-xs break-words text-muted-foreground sm:truncate">Updated {day(Number(r.updated))}{r.topCategory ? ` · mostly ${r.topCategory}` : ""}</span>
                    </span>
                    {/* on a phone the total and status drop to their own line under the title */}
                    <span className="flex shrink-0 items-center gap-2 max-sm:order-last max-sm:w-full max-sm:justify-between max-sm:pl-[52px] sm:flex-col sm:items-end sm:gap-1">
                      <b className="text-sm tabular-nums">{fmt(Number(r.total))}</b>
                      <span className={cn("rounded-full border px-2 py-0.5 text-[11px]", status.c)}>{status.t}</span>
                    </span>
                    <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open === r.id && "rotate-180")} />
                  </button>
                  <button type="button" onClick={() => setAsking(r)} disabled={busy === r.id} aria-label={`Delete ${cfg.noun}`} className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad disabled:opacity-60">
                    {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
                {open === r.id && <div className="border-t border-primary/30 bg-background/40"><SplitDetail id={r.id} /></div>}
              </li>
            );
          })}
        </ul>
      ) : (
        <>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted-foreground uppercase">
              <tr>{cfg.cols.map((c) => <th key={c.h} className="px-3 py-2 font-semibold">{c.h}</th>)}<th className="w-24 px-3 py-2"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((r) => (
                <Fragment key={r.id}>
                <tr className="hover:bg-surface-2/50">
                  {cfg.cols.map((c, i) => <td key={c.h} className={cn("px-3 py-2.5", i === 0 && "font-medium")}>{c.cell(r)}</td>)}
                  <td className="px-3 py-2.5">
                    <span className="flex items-center justify-end gap-1">
                      {moreBtn(r, "size-8")}
                      {cfg.link && <a href={cfg.link(r)} target="_blank" rel="noopener" aria-label="Open" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary"><ExternalLink className="size-4" /></a>}
                      <button type="button" onClick={() => setAsking(r)} disabled={busy === r.id} aria-label={`Delete ${cfg.noun}`} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad disabled:opacity-60">
                        {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      </button>
                    </span>
                  </td>
                </tr>
                {more && open === r.id && <tr className="bg-surface-2/40"><td colSpan={cfg.cols.length + 1}><SplitDetail id={r.id} /></td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {/* on a phone, each row becomes a card with its details underneath */}
        <ul className="divide-y divide-line md:hidden">
          {shown.map((r) => (
            <li key={r.id} className="px-4 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <b className="min-w-0 break-words text-sm font-medium">{cfg.cols[0].cell(r)}</b>
                <span className="flex shrink-0 items-center gap-1">
                  {moreBtn(r, "size-9")}
                  {cfg.link && <a href={cfg.link(r)} target="_blank" rel="noopener" aria-label="Open" className="grid size-9 place-items-center rounded-md text-muted-foreground active:bg-surface-2 hover:text-primary"><ExternalLink className="size-4" /></a>}
                  <button type="button" onClick={() => setAsking(r)} disabled={busy === r.id} aria-label={`Delete ${cfg.noun}`} className="grid size-9 place-items-center rounded-md text-muted-foreground active:bg-surface-2 hover:text-bad disabled:opacity-60">
                    {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </span>
              </div>
              <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                {cfg.cols.slice(1).map((c) => (
                  <div key={c.h} className="contents"><dt className="text-muted-foreground">{c.h}</dt><dd className="min-w-0 break-words">{c.cell(r)}</dd></div>
                ))}
              </dl>
              {more && open === r.id && <div className="mt-2 rounded-lg bg-surface-2/40"><SplitDetail id={r.id} /></div>}
            </li>
          ))}
        </ul>
        </>
      )}
      {total > 0 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2.5 text-xs text-muted-foreground">
          <span className="tabular-nums">Showing {(page - 1) * size + 1}–{Math.min(page * size, total)} of {total}</span>
          <span className="flex items-center gap-2">
            <span className="flex items-center gap-1.5">Rows
              <span className="w-[4.5rem]"><Dropdown label="Rows per page" value={String(size)} onChange={(v) => { setSize(Number(v)); setPage(1); }} options={[10, 25, 50, 100].map((n) => ({ v: String(n), label: String(n) }))} triggerClassName="h-8 bg-surface-2 px-2.5 text-xs" /></span>
            </span>
            <Button type="button" variant="outline" size="sm" disabled={page <= 1 || fetching} onClick={() => setPage((x) => x - 1)} aria-label="Previous page"><ChevronLeft /></Button>
            <span className="min-w-16 text-center tabular-nums">Page {page} of {Math.max(1, Math.ceil(total / size))}</span>
            <Button type="button" variant="outline" size="sm" disabled={page >= Math.ceil(total / size) || fetching} onClick={() => setPage((x) => x + 1)} aria-label="Next page"><ChevronRight /></Button>
          </span>
        </nav>
      )}
      <ConfirmDialog open={!!asking} busy={!!busy} title={`Delete this ${cfg.noun}?`} text={asking ? cfg.confirm(asking) : ""} onConfirm={() => asking && remove(asking)} onCancel={() => setAsking(null)} />
    </div>
  );
}
