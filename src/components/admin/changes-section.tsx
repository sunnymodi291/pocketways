"use client";

import { ArrowRight, Building2, Check, ClipboardCheck, Loader2, MapPin, Search, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FIELDS, type Item, type Kind } from "./fields";
import { cn } from "@/lib/utils";
import { Badge, EmptyState, Segmented } from "./ui";

export type Change = {
  id: number; kind: Kind; itemId: string; data: Item; authorId: string; authorName: string; authorEmail: string;
  created: number; status: "pending" | "approved" | "rejected"; reviewedBy: string | null; reviewed: number | null; note: string | null;
};

/** The change requests the signed-in person may see (an admin sees all, an editor their own), kept fresh by `reload`. */
export function useChanges() {
  const [changes, setChanges] = useState<Change[] | null>(null);
  const reload = useCallback(() => {
    fetch("/api/admin/changes").then((r) => (r.ok ? r.json() : { changes: [] })).then((d) => setChanges(d.changes ?? [])).catch(() => setChanges((c) => c ?? []));
  }, []);
  useEffect(reload, [reload]);
  return { changes, reload };
}

const NOUN: Record<Kind, string> = { destination: "Destination", origin: "City", vibe: "Vibe" };
export const nameOf = (kind: Kind, d: Item) => String(kind === "vibe" ? d.label : d.name) || d.id;
const short = (s: string) => (s.length > 220 ? s.slice(0, 220) + "…" : s);
const show = (v: unknown): string => {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return "empty";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (Array.isArray(v)) return short(v.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(", "));
  return short(typeof v === "object" ? JSON.stringify(v) : String(v));
};

/** Month lists are sets: 10, 11, 1 is the same as 1, 10, 11. The editor's form sorts them, so compare them sorted. */
const norm = (v: unknown) => (Array.isArray(v) && v.every((x) => typeof x === "number") ? [...v].sort((a, b) => a - b) : v);

/** The fields that differ between what is live now and what was asked for. */
function diff(kind: Kind, live: Item | undefined, next: Item) {
  const label = new Map(FIELDS[kind].map((f) => [f.key, f.label]));
  const keys = [...new Set([...Object.keys(live ?? {}), ...Object.keys(next)])];
  return keys
    .filter((k) => JSON.stringify(norm(live?.[k]) ?? null) !== JSON.stringify(norm(next[k]) ?? null))
    .map((k) => ({ key: k, label: label.get(k) ?? k, from: live ? show(norm(live[k])) : null, to: show(norm(next[k])) }));
}

function ago(sec: number) {
  const s = Math.max(0, Date.now() / 1000 - sec);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(sec * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/**
 * Admins: the requests waiting for a decision, each showing what would change, with Approve and Reject.
 * Editors: their own requests and what happened to them.
 */
export function ChangesSection({ role, changes, live, onDecided }: {
  role: "admin" | "editor"; changes: Change[] | null; live: (kind: Kind, id: string) => Item | undefined; onDecided: (kind: Kind, item: Item | null) => void;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [gone, setGone] = useState<Record<number, Change["status"]>>({}); // decided in this visit, shown at once
  const [tab, setTab] = useState<"waiting" | "decided" | "all">("waiting");
  const [q, setQ] = useState("");

  if (changes === null) return <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}</div>;
  if (!changes.length) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState icon={ClipboardCheck} title={role === "admin" ? "Nothing to review" : "No changes yet"}
          text={role === "admin" ? "When an editor saves a change to a destination, city or vibe, it waits here for you." : "Changes you save are sent to an admin. You can follow what happens to them here."} />
      </div>
    );
  }

  const decide = async (c: Change, decision: "approve" | "reject") => {
    setBusy(c.id);
    try {
      const r = await fetch("/api/admin/changes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, decision, note: decision === "reject" ? note.trim() || undefined : undefined }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; status?: Change["status"]; item?: Item };
      if (!r.ok) return void toast(j.error || "Couldn't save the decision");
      setGone((g) => ({ ...g, [c.id]: decision === "approve" ? "approved" : "rejected" }));
      if (decision === "approve" && j.item) onDecided(c.kind, j.item);
      toast(decision === "approve" ? `Approved. ${nameOf(c.kind, c.data)} is live within a few minutes.` : "Rejected");
      setRejecting(null); setNote("");
    } finally { setBusy(null); }
  };

  const tone = (s: Change["status"]) => (s === "approved" ? "good" : s === "rejected" ? "bad" : "warn");
  const label = (s: Change["status"]) => (s === "approved" ? "Approved" : s === "rejected" ? "Rejected" : role === "admin" ? "Waiting for you" : "Waiting for approval");

  const statusOf = (c: Change) => gone[c.id] ?? c.status;
  const counts = { waiting: changes.filter((c) => statusOf(c) === "pending").length, approved: changes.filter((c) => statusOf(c) === "approved").length, rejected: changes.filter((c) => statusOf(c) === "rejected").length };
  const shown = changes.filter((c) => (tab === "all" || (tab === "waiting") === (statusOf(c) === "pending")) && (!q.trim() || `${nameOf(c.kind, c.data)} ${c.authorName} ${c.authorEmail}`.toLowerCase().includes(q.trim().toLowerCase())));
  const KIND_ICON = { destination: MapPin, origin: Building2, vibe: Sparkles } as const;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {([["Waiting", counts.waiting, "text-primary"], ["Approved", counts.approved, "text-good"], ["Rejected", counts.rejected, "text-bad"]] as const).map(([l, v, c]) => (
          <div key={l} className="min-w-0 rounded-xl border border-line bg-surface px-3 py-2.5 sm:px-4 sm:py-3"><span className="block truncate text-xs text-muted-foreground">{l}</span><b className={cn("mt-0.5 block text-xl tabular-nums sm:text-2xl", v > 0 && c)}>{v}</b></div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or editor" aria-label="Search changes" className="h-10 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm outline-none focus:border-primary" /></div>
        <Segmented value={tab} onChange={setTab} label="Show" options={[{ value: "waiting", label: "Waiting", badge: counts.waiting }, { value: "decided", label: "Decided" }, { value: "all", label: "All" }]} />
      </div>
      {!shown.length && <div className="rounded-xl border border-line bg-surface"><EmptyState icon={ClipboardCheck} title={tab === "waiting" ? "Nothing waiting" : "Nothing here"} text={q ? "Try a different search." : tab === "waiting" ? "Everything has been decided." : "No changes in this view."} /></div>}
    <ul className="space-y-3">
      {shown.map((c) => {
        const status = gone[c.id] ?? c.status;
        const waiting = status === "pending";
        const before = live(c.kind, c.itemId);
        const rows = waiting && role === "admin" ? diff(c.kind, before, c.data) : [];
        return (
          <li key={c.id} className={cn("overflow-hidden rounded-xl border border-line border-l-4 bg-surface p-4", status === "approved" ? "border-l-good" : status === "rejected" ? "border-l-bad" : "border-l-primary")}>
            <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
              {(() => { const I = KIND_ICON[c.kind]; return <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><I className="size-5" /></span>; })()}
              <div className="min-w-0 flex-1">
                <b className="block truncate text-sm font-semibold">{nameOf(c.kind, c.data)}</b>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Badge>{NOUN[c.kind]}</Badge>
                  <Badge tone={before ? "muted" : "primary"}>{before ? "Edit" : "New"}</Badge>
                  {role === "admin" && <span>by {c.authorName || c.authorEmail}</span>}
                  <span>{ago(c.created)}</span>
                </span>
              </div>
              <Badge tone={tone(status)}>{label(status)}</Badge>
            </div>

            {waiting && role === "admin" && (
              <>
                <div className="mt-3 rounded-lg bg-surface-2/50 p-3 text-xs">
                  {!before && <p className="text-muted-foreground">A new {NOUN[c.kind].toLowerCase()}. It appears on the site when you approve it.</p>}
                  {before && !rows.length && <p className="text-muted-foreground">Nothing differs from what is live now.</p>}
                  {before && rows.length > 0 && (
                    <dl className="space-y-2.5">
                      <p className="text-muted-foreground">{rows.length} field{rows.length === 1 ? "" : "s"} changed</p>
                      {rows.slice(0, 12).map((d) => (
                        <div key={d.key}>
                          <dt className="mb-1 font-semibold">{d.label}</dt>
                          <dd className="grid items-stretch gap-1.5 sm:grid-cols-[1fr_auto_1fr]">
                            <span className="min-w-0 rounded-md bg-bad/10 px-2 py-1.5 break-words text-bad/90"><span className="mb-0.5 block text-[10px] font-semibold uppercase opacity-70">Now</span>{d.from}</span>
                            <ArrowRight aria-hidden className="mx-auto hidden size-4 self-center text-muted-foreground sm:block" />
                            <span className="min-w-0 rounded-md bg-good/10 px-2 py-1.5 break-words text-good"><span className="mb-0.5 block text-[10px] font-semibold uppercase opacity-70">After</span>{d.to}</span>
                          </dd>
                        </div>
                      ))}
                      {rows.length > 12 && <p className="text-muted-foreground">and {rows.length - 12} more fields</p>}
                    </dl>
                  )}
                </div>
                {rejecting === c.id ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Why? (optional, the editor sees this)" aria-label="Reason for rejecting"
                      className="h-10 min-w-[200px] flex-1 rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-primary" />
                    <Button type="button" variant="outline" onClick={() => { setRejecting(null); setNote(""); }} disabled={busy === c.id}>Cancel</Button>
                    <Button type="button" onClick={() => decide(c, "reject")} disabled={busy === c.id} className="bg-bad text-white hover:bg-bad/90">{busy === c.id ? <Loader2 className="animate-spin" /> : <X />} Reject</Button>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button type="button" onClick={() => decide(c, "approve")} disabled={busy === c.id}>{busy === c.id ? <Loader2 className="animate-spin" /> : <Check />} Approve</Button>
                    <Button type="button" variant="outline" onClick={() => { setRejecting(c.id); setNote(""); }} disabled={busy === c.id}>Reject</Button>
                  </div>
                )}
              </>
            )}

            {!waiting && (
              <p className="mt-2 text-xs text-muted-foreground">
                {status === "approved" ? "Approved" : "Rejected"}{c.reviewedBy ? ` by ${c.reviewedBy}` : ""}{c.reviewed ? ` · ${ago(c.reviewed)}` : ""}
                {c.note && status === "rejected" && <span className="mt-1 block text-foreground">“{c.note}”</span>}
              </p>
            )}
          </li>
        );
      })}
    </ul>
    </div>
  );
}
