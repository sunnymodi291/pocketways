"use client";

import { ScrollText, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyState } from "./ui";

interface Row { id: number; at: number; actor: string; action: string; detail: string }
const when = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Admins: who changed which setting, or who got or lost editor access, and when. Newest first. Can be deleted. */
export function AuditSection() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = () => fetch("/api/admin/audit").then((r) => (r.ok ? r.json() : { rows: [] })).then((j) => setRows(j.rows)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const wipe = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/audit", { method: "DELETE" });
      if (!r.ok) throw new Error();
      const j = await r.json().catch(() => ({}));
      toast(`Deleted ${j.cleared ?? 0} ${j.cleared === 1 ? "entry" : "entries"}`);
      await load();
    } catch { toast("Couldn't delete the log"); }
    setBusy(false);
    setAsk(false);
  };

  if (!rows) return <Skeleton className="h-64 rounded-xl" />;
  if (!rows.length) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={ScrollText} title="Nothing logged yet" text="Changes to settings and editor access will be listed here, with who made them." /></div>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Latest {rows.length} {rows.length === 1 ? "entry" : "entries"}, newest first.</p>
        <Button variant="outline" size="sm" className="border-bad/50 text-bad hover:bg-bad/10 hover:text-bad" onClick={() => setAsk(true)}><Trash2 /> Delete all</Button>
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {rows.map((r) => {
          const [first, ...rest] = r.detail.split("\n");
          const removed = r.action === "Audit log deleted";
          return (
            <li key={r.id} className={cn("px-4 py-3", removed && "bg-bad/5")}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5"><b className={cn("flex items-center gap-1.5 text-sm", removed && "text-bad")}>{removed && <Trash2 className="size-3.5" />}{r.action}</b><span className="text-xs text-muted-foreground tabular-nums">{when(r.at)}</span></div>
              {first && <p className="mt-0.5 text-sm break-words">{first}</p>}
              {rest.length > 0 && (
                <details className="mt-1.5 text-xs">
                  <summary className="cursor-pointer font-medium text-primary hover:underline">Show everything that was deleted</summary>
                  <ol className="mt-2 max-h-72 space-y-1.5 overflow-y-auto rounded-lg bg-surface-2/60 p-3">
                    {rest.map((l, i) => <li key={i} className="break-words text-muted-foreground">{l}</li>)}
                  </ol>
                </details>
              )}
              <p className="mt-0.5 text-xs break-all text-muted-foreground">by {r.actor}</p>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={ask}
        busy={busy}
        title="Delete the whole audit log?"
        text="This permanently deletes every entry and cannot be undone. One new line will record that you deleted the log, listing everything that was removed."
        confirmLabel="Delete log"
        onConfirm={wipe}
        onCancel={() => setAsk(false)}
      />
    </div>
  );
}
