"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Lets a signed-in person ask the admins for editor access. */
export function EditorRequestDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [state, setState] = useState<"loading" | "none" | "waiting" | "member">("loading");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [canRemind, setCanRemind] = useState(false);

  useEffect(() => {
    if (!open) return;
    setState("loading");
    fetch("/api/staff-request").then((r) => (r.ok ? r.json() : { state: "none" })).then((d) => { setState(d.state); setCanRemind(d.canRemind === true); }).catch(() => setState("none"));
  }, [open]);

  const send = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/staff-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't send your request");
      setState("waiting");
      toast("Request sent. An admin will look at it.");
    } finally { setBusy(false); }
  };

  const remind = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/staff-request", { method: "PUT" });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) { toast(j.error || "Couldn't send the reminder"); setCanRemind(false); return; }
      setCanRemind(false);
      toast("Reminder sent to the admins.");
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Help improve Pocketways</DialogTitle>
          <DialogDescription>
            {state === "waiting" ? "Your request is with the admins. You'll see an Editor dashboard in this menu once it is approved."
              : state === "member" ? "You already have access. Open it from your account menu."
              : "Editors can update destinations, home cities and vibes. An admin approves every change before it shows in the app."}
          </DialogDescription>
        </DialogHeader>
        {state === "none" && (
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={3} placeholder="Anything the admins should know? (optional)" aria-label="Note for the admins"
            className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary" />
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>{state === "none" ? "Cancel" : "Close"}</Button>
          {state === "waiting" && (
            <Button type="button" onClick={remind} disabled={busy || !canRemind} title={canRemind ? undefined : "You can remind the admins once a day"}>{busy && <Loader2 className="animate-spin" />} {canRemind ? "Remind admins" : "Reminder sent"}</Button>
          )}
          {state === "none" && <Button type="button" onClick={send} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Send request</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
