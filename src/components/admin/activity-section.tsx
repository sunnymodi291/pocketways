"use client";

import { Activity, Building2, CheckCheck, Clock, Inbox, MapPin, Sparkles, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Badge, EmptyState, Segmented, StatCard } from "./ui";

type Editor = { id: string; name: string; email: string; submitted: number; approved: number; rejected: number; waiting: number; last: number };
type Recent = { id: number; kind: string; item: string; author: string; status: "pending" | "approved" | "rejected"; created: number; reviewedBy: string | null; reviewed: number | null; note: string | null };
type Data = { daily: { day: string; n: number }[]; total: { submitted: number; approved: number; rejected: number; waiting: number }; medianReviewSeconds: number | null; editors: Editor[]; recent: Recent[] };

const NOUN: Record<string, string> = { destination: "destination", origin: "city", vibe: "vibe" };
const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const span = (s: number | null) => (s === null ? "None yet" : s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`);
const rate = (e: { approved: number; rejected: number }) => (e.approved + e.rejected ? `${Math.round((e.approved / (e.approved + e.rejected)) * 100)}%` : "–");

const KIND_ICON = { destination: MapPin, origin: Building2, vibe: Sparkles } as const;
const ago = (sec: number) => { const x = Math.max(0, Date.now() / 1000 - sec); return x < 60 ? "just now" : x < 3600 ? `${Math.floor(x / 60)} min ago` : x < 86400 ? `${Math.floor(x / 3600)} h ago` : day(sec); };

/** Admins: how the editors are doing. Who sent what, how much was approved, how long review takes, and the latest requests. */
export function ActivitySection() {
  const [d, setD] = useState<Data | null>(null);
  const [show, setShow] = useState<"all" | "pending" | "approved" | "rejected">("all");
  useEffect(() => {
    fetch("/api/admin/activity").then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null));
  }, []);
  const recent = useMemo(() => (d?.recent ?? []).filter((r) => show === "all" || r.status === show), [d, show]);

  if (!d) return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>;
  if (!d.total.submitted) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={Activity} title="No editor activity yet" text="Once editors send changes, you will see who changed what here." /></div>;
  const decided = d.total.approved + d.total.rejected;
  const top = Math.max(1, ...d.daily.map((x) => x.n));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Inbox} label="Sent" value={d.total.submitted} note="changes by editors" />
        <StatCard icon={CheckCheck} label="Approved" value={d.total.approved} note={decided ? `${Math.round((d.total.approved / decided) * 100)}% of decided` : "none decided yet"} />
        <StatCard icon={XCircle} label="Rejected" value={d.total.rejected} note={`${d.total.waiting} still waiting`} />
        <StatCard icon={Clock} label="Review time" value={span(d.medianReviewSeconds)} note="typical wait for a decision" />
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <div className="mb-3 flex items-baseline justify-between"><h3 className="text-sm font-semibold">Changes sent, last 14 days</h3><span className="text-xs text-muted-foreground tabular-nums">{d.daily.reduce((t, x) => t + x.n, 0)} in total</span></div>
        <div className="flex h-24 items-end gap-1.5" role="img" aria-label="Changes sent per day">
          {d.daily.map((x) => (
            <div key={x.day} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${x.n} on ${day(Date.parse(x.day) / 1000)}`}>
              <span className="text-[10px] text-muted-foreground tabular-nums opacity-0 group-hover:opacity-100">{x.n || ""}</span>
              <span className={cn("w-full rounded-t-md transition-colors", x.n ? "bg-primary/80 group-hover:bg-primary" : "bg-surface-2")} style={{ height: `${x.n ? Math.max(8, (x.n / top) * 100) : 4}%` }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>{day(Date.parse(d.daily[0].day) / 1000)}</span><span>today</span></div>
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold">Editors</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {d.editors.map((e) => {
            const tot = Math.max(1, e.submitted);
            return (
              <div key={e.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">{(e.name || e.email)[0]?.toUpperCase()}</span>
                  <span className="min-w-0 flex-1"><b className="block truncate text-sm font-semibold">{e.name || e.email}</b>{e.name && <span className="block truncate text-xs text-muted-foreground">{e.email}</span>}</span>
                  <span className="text-right"><b className="block text-lg tabular-nums">{rate(e)}</b><span className="text-[11px] text-muted-foreground">approved</span></span>
                </div>
                <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-surface-2" role="img" aria-label={`${e.approved} approved, ${e.rejected} rejected, ${e.waiting} waiting`}>
                  <span className="bg-good" style={{ width: `${(e.approved / tot) * 100}%` }} /><span className="bg-bad" style={{ width: `${(e.rejected / tot) * 100}%` }} /><span className="bg-warn" style={{ width: `${(e.waiting / tot) * 100}%` }} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span><b className="text-foreground tabular-nums">{e.submitted}</b> sent</span>
                  <span className="text-good"><b className="tabular-nums">{e.approved}</b> approved</span>
                  <span className="text-bad"><b className="tabular-nums">{e.rejected}</b> rejected</span>
                  <span className="text-warn"><b className="tabular-nums">{e.waiting}</b> waiting</span>
                  <span className="ml-auto">last change {ago(e.last)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <b className="text-sm">Latest changes</b>
          <Segmented value={show} onChange={setShow} label="Show" options={[{ value: "all", label: "All" }, { value: "pending", label: "Waiting" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }]} />
        </div>
        {!recent.length ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing here.</p> : (
          <ul className="divide-y divide-line">
            {recent.map((r) => {
              const Icon = KIND_ICON[r.kind as keyof typeof KIND_ICON] ?? MapPin;
              return (
                <li key={r.id} className="flex items-start gap-3 px-4 py-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
                  <span className="min-w-0 flex-1 text-sm">
                    <b className="font-medium">{r.item}</b> <span className="text-muted-foreground">({NOUN[r.kind] ?? r.kind}) by {r.author}</span>
                    <span className="block text-xs text-muted-foreground">{r.reviewedBy ? `${r.status === "approved" ? "Approved" : "Rejected"} by ${r.reviewedBy} · ${ago(r.reviewed ?? r.created)}` : `Sent ${ago(r.created)}`}</span>
                    {r.note && r.status === "rejected" && <span className="mt-1 block rounded-md bg-surface-2 px-2 py-1 text-xs">“{r.note}”</span>}
                  </span>
                  <Badge tone={r.status === "approved" ? "good" : r.status === "rejected" ? "bad" : "warn"}>{r.status === "pending" ? "Waiting" : r.status === "approved" ? "Approved" : "Rejected"}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
