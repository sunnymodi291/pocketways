"use client";

import { Check, Loader2, Plus, ShieldCheck, Trash2, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog, EmptyState } from "./ui";

type Editor = { email: string; created: number; name: string | null; image: string | null };
type Req = { email: string; name: string; note: string; created: number };

/** Admin only: who has editor access. Editors can change destinations, cities and vibes, but an admin approves everything. */
export function TeamSection() {
  const [editors, setEditors] = useState<Editor[] | null>(null);
  const [requests, setRequests] = useState<Req[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Editor | null>(null);

  const load = useCallback(() => {
    fetch("/api/admin/team").then((r) => (r.ok ? r.json() : { editors: [] })).then((d) => { setEditors(d.editors ?? []); setRequests(d.requests ?? []); }).catch(() => setEditors([]));
  }, []);
  useEffect(load, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const r = await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't add them");
      toast("Added. They can open the editor dashboard after signing in with that Google account.");
      setEmail("");
      load();
    } finally { setBusy(false); }
  };
  const answer = async (x: Req, approve: boolean) => {
    setBusy(true);
    try {
      const r = approve
        ? await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: x.email }) })
        : await fetch(`/api/admin/team?request=${encodeURIComponent(x.email)}`, { method: "DELETE" });
      if (!r.ok) return void toast("Couldn't save that");
      toast(approve ? `${x.name || x.email} is now an editor` : "Request declined");
      load();
    } finally { setBusy(false); }
  };
  const remove = async (x: Editor) => {
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/team?email=${encodeURIComponent(x.email)}`, { method: "DELETE" });
      if (!r.ok) return void toast("Couldn't remove them");
      setEditors((l) => (l ?? []).filter((y) => y.email !== x.email));
      toast("Editor access removed");
    } finally { setBusy(false); setAsking(null); }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-surface p-4">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <span><b className="text-foreground">Editors</b> can change destinations, home cities and vibes, but every change waits for your approval before it shows in the app. They cannot delete anything and cannot see users, polls, shared links or reminders.</span>
        </p>
        <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their Google email address" aria-label="Email address" required
            className="h-10 min-w-[220px] flex-1 rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-primary sm:max-w-sm" />
          <Button type="submit" disabled={busy || !email.trim()}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Add editor</Button>
        </form>
      </div>

      {requests.length > 0 && (
        <div className="rounded-xl border border-primary/40 bg-surface">
          <b className="block border-b border-line px-4 py-2.5 text-sm">Requests for access <span className="ml-1 rounded-full bg-primary/15 px-2 text-[11px] text-primary">{requests.length}</span></b>
          <ul className="divide-y divide-line">
            {requests.map((x) => (
              <li key={x.email} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm font-medium">{x.name || x.email}</b>
                  {x.name && <span className="block truncate text-xs text-muted-foreground">{x.email}</span>}
                  {x.note && <span className="mt-1 block text-xs">“{x.note}”</span>}
                </span>
                <Button type="button" size="sm" onClick={() => answer(x, true)} disabled={busy}><Check /> Approve</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => answer(x, false)} disabled={busy}><X /> Decline</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editors === null ? (
        <div className="space-y-2 rounded-xl border border-line bg-surface p-3"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : !editors.length ? (
        <div className="rounded-xl border border-line bg-surface"><EmptyState icon={UserPlus} title="No editors yet" text="Add someone's Google email above to let them help with destinations, cities and vibes." /></div>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
          {editors.map((x) => (
            <li key={x.email} className="flex items-center gap-3 px-4 py-3">
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-surface-2 text-sm font-bold text-primary">
                {x.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={x.image} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : (x.name || x.email)[0].toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm font-medium">{x.name || x.email}</b>
                <span className="block truncate text-xs text-muted-foreground">{x.name ? x.email : "Has not signed in yet"}</span>
              </span>
              <button type="button" onClick={() => setAsking(x)} aria-label={`Remove ${x.email}`} className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad"><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={!!asking} busy={busy} title="Remove editor access?" confirmLabel="Remove"
        text={asking ? `${asking.name || asking.email} will no longer be able to open the dashboard. Changes they already sent stay in the review list.` : ""}
        onConfirm={() => asking && remove(asking)} onCancel={() => setAsking(null)} />
    </div>
  );
}
