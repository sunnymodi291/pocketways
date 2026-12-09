"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Dropdown } from "@/components/kit";
import { LEGAL } from "@/lib/legal-config";
import { ConfirmDialog } from "./ui";

/**
 * A "Clear data" button for the pages built on the recorded clicks (heatmaps, retention, journeys all read the same table), so
 * storage can be freed from wherever you are. Optionally limited to one page, which is only offered where it makes sense.
 */
export function ClearData({ onCleared, page, pageLabel, what = "recorded clicks and page views" }: { onCleared: () => void; page?: string; pageLabel?: string; what?: string }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [keep, setKeep] = useState("0");
  const [scope, setScope] = useState<"all" | "page">("all");

  const run = async () => {
    setBusy(true);
    try {
      const q = new URLSearchParams({ keep });
      if (scope === "page" && page) q.set("page", page);
      const r = await fetch(`/api/admin/journeys?${q}`, { method: "DELETE" });
      if (!r.ok) throw new Error();
      const j = (await r.json()) as { events: number };
      setAsking(false);
      onCleared();
      toast(`Cleared ${j.events.toLocaleString()} ${j.events === 1 ? "record" : "records"}`);
    } catch { toast("Couldn't clear the data. Try again"); }
    finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" onClick={() => setAsking(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-sm font-medium transition-colors hover:border-bad/60 hover:bg-bad/10 hover:text-bad"><Trash2 className="size-4" /> Clear data</button>
      <ConfirmDialog
        open={asking}
        busy={busy}
        title="Clear recorded data?"
        text={
          <span className="block space-y-3">
            <span className="block">This permanently deletes the {what}. The same records feed User journeys, Retention and Heatmaps, so those pages empty too. It cannot be undone, and a line is added to the audit log. Anything older than {LEGAL.visitRetentionDays} days is removed automatically anyway.</span>
            <span className="block"><Dropdown label="What to delete" value={keep} onChange={setKeep} options={[{ v: "0", label: "Everything" }, { v: "7", label: "Only older than 7 days" }, { v: "14", label: "Only older than 14 days" }]} triggerClassName="h-10 rounded-xl bg-surface-2/60 px-3 text-sm" /></span>
            {page && <span className="block"><Dropdown label="Which page" value={scope} onChange={(v) => setScope(v as "all" | "page")} options={[{ v: "all", label: "All pages" }, { v: "page", label: `Only ${pageLabel ?? page}` }]} triggerClassName="h-10 rounded-xl bg-surface-2/60 px-3 text-sm" /></span>}
          </span>
        }
        confirmLabel="Clear"
        onConfirm={run}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
