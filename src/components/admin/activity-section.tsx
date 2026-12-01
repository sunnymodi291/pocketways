"use client";

import { Activity, CheckCheck, Clock, Inbox, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge, EmptyState, StatCard } from "./ui";

type Editor = { id: string; name: string; email: string; submitted: number; approved: number; rejected: number; waiting: number; last: number };
type Recent = { id: number; kind: string; item: string; author: string; status: "pending" | "approved" | "rejected"; created: number; reviewedBy: string | null; reviewed: number | null; note: string | null };
type Data = { total: { submitted: number; approved: number; rejected: number; waiting: number }; medianReviewSeconds: number | null; editors: Editor[]; recent: Recent[] };

const NOUN: Record<string, string> = { destination: "destination", origin: "city", vibe: "vibe" };
const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const span = (s: number | null) => (s === null ? "None yet" : s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : s < 86400 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} d`);
const rate = (e: { approved: number; rejected: number }) => (e.approved + e.rejected ? `${Math.round((e.approved / (e.approved + e.rejected)) * 100)}%` : "–");

/** Admins: how the editors are doing. Who sent what, how much was approved, how long review takes, and the latest requests. */
export function ActivitySection() {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    fetch("/api/admin/activity").then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null));
  }, []);

  if (!d) return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>;
  if (!d.total.submitted) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={Activity} title="No editor activity yet" text="Once editors send changes, you will see who changed what here." /></div>;
  const decided = d.total.approved + d.total.rejected;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Inbox} label="Sent" value={d.total.submitted} note="changes by editors" />
        <StatCard icon={CheckCheck} label="Approved" value={d.total.approved} note={decided ? `${Math.round((d.total.approved / decided) * 100)}% of decided` : "none decided yet"} />
        <StatCard icon={XCircle} label="Rejected" value={d.total.rejected} note={`${d.total.waiting} still waiting`} />
        <StatCard icon={Clock} label="Review time" value={span(d.medianReviewSeconds)} note="typical wait for a decision" />
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <b className="block border-b border-line px-4 py-2.5 text-sm">Editors</b>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-[11px] text-muted-foreground uppercase"><tr>{["Editor", "Sent", "Approved", "Rejected", "Waiting", "Approval rate", "Last change"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {d.editors.map((e) => (
                <tr key={e.id}>
                  <td className="px-3 py-2.5"><b className="block font-medium">{e.name || e.email}</b>{e.name && <span className="text-xs text-muted-foreground">{e.email}</span>}</td>
                  <td className="px-3 py-2.5 tabular-nums">{e.submitted}</td>
                  <td className="px-3 py-2.5 tabular-nums text-good">{e.approved}</td>
                  <td className="px-3 py-2.5 tabular-nums text-bad">{e.rejected}</td>
                  <td className="px-3 py-2.5 tabular-nums">{e.waiting}</td>
                  <td className="px-3 py-2.5 tabular-nums">{rate(e)}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{day(e.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface">
        <b className="block border-b border-line px-4 py-2.5 text-sm">Latest changes</b>
        <ul className="divide-y divide-line">
          {d.recent.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1"><b className="font-medium">{r.item}</b> <span className="text-muted-foreground">({NOUN[r.kind] ?? r.kind}) by {r.author}</span>
                {r.note && r.status === "rejected" && <span className="block text-xs text-muted-foreground">“{r.note}”</span>}</span>
              <Badge tone={r.status === "approved" ? "good" : r.status === "rejected" ? "bad" : "warn"}>{r.status === "pending" ? "Waiting" : r.status === "approved" ? "Approved" : "Rejected"}</Badge>
              <span className="text-xs text-muted-foreground">{r.reviewedBy ? `${r.reviewedBy} · ${day(r.reviewed ?? r.created)}` : day(r.created)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
