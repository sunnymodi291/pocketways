"use client";

import { ExternalLink, Loader2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { MONTHS, destOf, fmt, originOf } from "@/lib/engine";
import { cn } from "@/lib/utils";

export type DataSection = "users" | "polls" | "shares" | "reminders";
type Row = Record<string, unknown> & { id: string };

const day = (s: number) => new Date(s * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dest = (id: unknown) => destOf(String(id))?.name ?? String(id);
const city = (id: unknown) => originOf(String(id))?.name ?? String(id);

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
};

/** A list of what people have created (users, polls, share links, reminders), with search and delete. */
export function DataSectionView({ section }: { section: DataSection }) {
  const cfg = CONFIG[section];
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setRows(null);
    fetch(`/api/admin/data?section=${section}`).then((r) => (r.ok ? r.json() : { rows: [] })).then((d) => setRows(d.rows ?? [])).catch(() => setRows([]));
  }, [section]);
  useEffect(load, [load]);

  const remove = async (r: Row) => {
    if (!confirm(cfg.confirm(r))) return;
    setBusy(r.id);
    try {
      const res = await fetch(`/api/admin/data?section=${section}&id=${encodeURIComponent(r.id)}`, { method: "DELETE" });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return void toast(j.error || "Couldn't delete");
      setRows((l) => (l ?? []).filter((x) => x.id !== r.id));
      toast("Deleted");
    } finally { setBusy(null); }
  };

  const shown = useMemo(() => (rows ?? []).filter((r) => !q || cfg.text(r).toLowerCase().includes(q.toLowerCase())), [rows, q, cfg]);
  if (rows === null) return <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>;
  return (
    <div className="rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`Search ${cfg.noun}s`}
          className="h-9 w-full max-w-xs rounded-lg border border-line bg-surface-2 px-2.5 text-sm outline-none focus:border-primary" />
        <span className="text-xs text-muted-foreground">{shown.length} of {rows.length} {cfg.noun}{rows.length === 1 ? "" : "s"}{rows.length >= 500 ? " (latest 500)" : ""}</span>
      </div>
      {!shown.length ? (
        <p className="p-6 text-center text-sm text-muted-foreground">{rows.length ? "Nothing matches that search." : cfg.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-muted-foreground uppercase">
              <tr>{cfg.cols.map((c) => <th key={c.h} className="px-3 py-2 font-semibold">{c.h}</th>)}<th className="w-24 px-3 py-2"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((r) => (
                <tr key={r.id} className="hover:bg-surface-2/50">
                  {cfg.cols.map((c, i) => <td key={c.h} className={cn("px-3 py-2.5", i === 0 && "font-medium")}>{c.cell(r)}</td>)}
                  <td className="px-3 py-2.5">
                    <span className="flex items-center justify-end gap-1">
                      {cfg.link && <a href={cfg.link(r)} target="_blank" rel="noopener" aria-label="Open" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-primary"><ExternalLink className="size-4" /></a>}
                      <button type="button" onClick={() => remove(r)} disabled={busy === r.id} aria-label={`Delete ${cfg.noun}`} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad disabled:opacity-60">
                        {busy === r.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}