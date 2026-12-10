"use client";

import { Check, Loader2, Plus, ShieldCheck, Trash2, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog, EmptyState } from "./ui";

type Editor = { email: string; role?: string; created: number; name: string | null; image: string | null };
type Req = { email: string; name: string; note: string; created: number };

/** Admin only: who has editor access. Editors can change destinations, cities and vibes, but an admin approves everything. */
export function TeamSection() {
  const [editors, setEditors] = useState<Editor[] | null>(null);
  const [requests, setRequests] = useState<Req[]>([]);
  const [email, setEmail] = useState("");
  const [isOwner, setIsOwner] = useState(false);
  const [role, setRole] = useState<"editor" | "admin">("editor");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<Editor | null>(null);

  const load = useCallback(() => {
    fetch("/api/admin/team").then((r) => (r.ok ? r.json() : { editors: [] })).then((d) => { setEditors(d.editors ?? []); setRequests(d.requests ?? []); setIsOwner(!!d.viewerIsOwner); }).catch(() => setEditors([]));
  }, []);
  useEffect(load, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const r = await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, role }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) return void toast(j.error || "Couldn't add them");
      // on the list at once; the reload below fills in their name and photo
      const added = email.trim().toLowerCase();
      setEditors((l) => [{ email: added, role, created: Math.floor(Date.now() / 1000), name: null, image: null }, ...(l ?? []).filter((y) => y.email !== added)]);
      setRequests((l) => l.filter((y) => y.email !== added));
      toast(role === "admin" ? "Invited as admin. They get an email, and every admin tool opens once they sign in with that Google account." : "Added. They can open the editor dashboard after signing in with that Google account.");
      setEmail("");
      load();
    } finally { setBusy(false); }
  };
  const answer = async (x: Req, approve: boolean) => {
    setBusy(true);
    const before = requests;
    setRequests((l) => l.filter((y) => y.email !== x.email)); // gone from the waiting list at once
    try {
      const r = approve
        ? await fetch("/api/admin/team", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: x.email }) })
        : await fetch(`/api/admin/team?request=${encodeURIComponent(x.email)}`, { method: "DELETE" });
      if (!r.ok) { setRequests(before); return void toast("Couldn't save that"); }
      toast(approve ? `${x.name || x.email} is now an editor` : "Request declined");
      load();
    } finally { setBusy(false); }
  };
  const remove = async (x: Editor) => {
    setBusy(true);
    const before = editors;
    setEditors((l) => (l ?? []).filter((y) => y.email !== x.email)); // gone at once, back only if the server refuses
    setAsking(null);
    try {
      const r = await fetch(`/api/admin/team?email=${encodeURIComponent(x.email)}`, { method: "DELETE" });
      if (!r.ok) { setEditors(before); return void toast("Couldn't remove them"); }
      toast("Editor access removed");
    } finally { setBusy(false); setAsking(null); }
  };

  const day = (t: number) => new Date(t * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Editors", editors ? String(editors.length) : "…", "have access now"], ["Waiting", String(requests.length), requests.length === 1 ? "request for access" : "requests for access"], ["Signed in", editors ? String(editors.filter((x) => x.name).length) : "…", "have opened the dashboard"]].map(([l, v, n]) => (
          <div key={l} className="rounded-xl border border-line bg-surface px-4 py-3"><div className="text-xs text-muted-foreground">{l}</div><div className="mt-0.5 text-2xl font-bold tabular-nums">{v}</div><div className="text-xs text-muted-foreground">{n}</div></div>
        ))}
      </div>

      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold"><UserPlus className="size-4 text-primary" /> {isOwner ? "Invite someone" : "Add an editor"}</h3>
            <p className="mt-1 text-xs text-muted-foreground">They sign in with this Google address and the dashboard opens for them. You can remove them at any time.</p>
            {isOwner && (
              <div className="mt-3 inline-flex rounded-lg border border-line p-0.5 text-xs" role="group" aria-label="Role">
                {(["editor", "admin"] as const).map((r) => (
                  <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)} className={"rounded-md px-3 py-1.5 font-medium " + (role === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{r === "admin" ? "Admin" : "Editor"}</button>
                ))}
              </div>
            )}
            <form onSubmit={add} className="mt-3 flex flex-wrap gap-2">
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their Google email address" aria-label="Email address" required
                className="h-10 min-w-[200px] flex-1 rounded-lg border border-line bg-surface-2 px-3 text-sm outline-none focus:border-primary" />
              <Button type="submit" disabled={busy || !email.trim()}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} {role === "admin" ? "Invite admin" : "Add editor"}</Button>
            </form>
          </div>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg border border-good/30 bg-good/5 p-3"><b className="mb-1 flex items-center gap-1.5 text-good"><ShieldCheck className="size-3.5" /> Editors can</b><ul className="list-disc space-y-0.5 pl-4 text-muted-foreground"><li>Change destinations</li><li>Change home cities</li><li>Change vibes and trending</li><li>Send changes for approval</li></ul></div>
            <div className="rounded-lg border border-bad/30 bg-bad/5 p-3"><b className="mb-1 flex items-center gap-1.5 text-bad"><X className="size-3.5" /> Editors cannot</b><ul className="list-disc space-y-0.5 pl-4 text-muted-foreground"><li>Delete anything</li><li>See users or their data</li><li>See analytics or settings</li><li>Publish without approval</li></ul></div>
          </div>
        </div>
      </div>

      {requests.length > 0 && (
        <div className="rounded-xl border border-primary/40 bg-surface">
          <b className="block border-b border-line px-4 py-2.5 text-sm">Requests for access <span className="ml-1 rounded-full bg-primary/15 px-2 text-[11px] text-primary">{requests.length}</span></b>
          <ul className="divide-y divide-line">
            {requests.map((x) => (
              <li key={x.email} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">{(x.name || x.email)[0].toUpperCase()}</span>
                <span className="min-w-0 flex-1 basis-48">
                  <b className="block truncate text-sm font-medium">{x.name || x.email}</b>
                  {x.name && <span className="block truncate text-xs text-muted-foreground">{x.email}</span>}
                  <span className="block text-xs text-muted-foreground">Asked on {day(x.created)}</span>
                  {x.note && <span className="mt-1.5 block rounded-lg bg-surface-2 px-2.5 py-1.5 text-xs">“{x.note}”</span>}
                </span>
                <Button type="button" size="sm" onClick={() => answer(x, true)} disabled={busy}><Check /> Approve</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => answer(x, false)} disabled={busy}><X /> Decline</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {editors === null ? (
        <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-24 rounded-xl" /><Skeleton className="h-24 rounded-xl" /></div>
      ) : !editors.length ? (
        <div className="rounded-xl border border-line bg-surface"><EmptyState icon={UserPlus} title="No editors yet" text="Add someone's Google email above to let them help with destinations, cities and vibes." /></div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {editors.map((x) => (
            <div key={x.email} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4">
              <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 text-sm font-bold text-primary">
                {x.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={x.image} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : (x.name || x.email)[0].toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><b className="truncate text-sm font-semibold">{x.name || x.email}</b><span className="rounded-full border border-primary/40 bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">{x.role === "admin" ? "Admin" : "Editor"}</span></span>
                {x.name && <span className="block truncate text-xs text-muted-foreground">{x.email}</span>}
                <span className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                  <span className={x.name ? "rounded-full border border-good/40 px-2 py-0.5 text-good" : "rounded-full border border-line px-2 py-0.5 text-muted-foreground"}>{x.name ? "has signed in" : "not signed in yet"}</span>
                  <span className="rounded-full border border-line px-2 py-0.5 text-muted-foreground">added {day(x.created)}</span>
                </span>
              </span>
              <button type="button" onClick={() => setAsking(x)} aria-label={`Remove ${x.email}`} className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-bad/10 hover:text-bad"><Trash2 className="size-4" /></button>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={!!asking} busy={busy} title="Remove editor access?" confirmLabel="Remove"
        text={asking ? `${asking.name || asking.email} will no longer be able to open the dashboard. Changes they already sent stay in the review list.` : ""}
        onConfirm={() => asking && remove(asking)} onCancel={() => setAsking(null)} />
    </div>
  );
}
