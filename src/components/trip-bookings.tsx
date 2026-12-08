"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BedDouble, Bus, Check, CircleEllipsis, ExternalLink, Lock, Loader2, Plane, Plus, Ticket, TrainFront, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAccount } from "@/lib/use-account";
import { useGate } from "@/lib/use-gate";
import { cn } from "@/lib/utils";

const KINDS = [
  { v: "flight", label: "Flight", icon: Plane },
  { v: "train", label: "Train", icon: TrainFront },
  { v: "bus", label: "Bus", icon: Bus },
  { v: "stay", label: "Stay", icon: BedDouble },
  { v: "ticket", label: "Ticket", icon: Ticket },
  { v: "other", label: "Other", icon: CircleEllipsis },
] as const;
type Kind = (typeof KINDS)[number]["v"];
interface Booking { id: number; kind: Kind; title: string; ref: string; date: string | null; link: string; note: string }

const WHY = { title: "Sign in to keep your bookings", description: "Save tickets, stays and confirmation codes for this trip in one place, and open them on any device." };
const field = "h-10 w-full min-w-0 rounded-lg border border-transparent bg-surface-2 px-3 text-sm outline-none transition-colors focus:border-primary";
const when = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j as T;
}

/** Tickets, stays and confirmation codes for one trip, kept in the signed-in person's account. */
export function TripBookings({ destId, destName }: { destId: string; destName: string }) {
  const qc = useQueryClient();
  const { isSignedIn } = useAccount();
  const { gate } = useGate();
  const key = ["bookings", destId];
  const [form, setForm] = useState<{ kind: Kind; title: string; ref: string; date: string; link: string; note: string } | null>(null);

  const list = useQuery({ queryKey: key, enabled: isSignedIn, queryFn: () => call<{ bookings: Booking[] }>(`/api/me/bookings?dest=${destId}`).then((r) => r.bookings) });
  const add = useMutation({
    mutationFn: (f: NonNullable<typeof form>) => call<{ id: number }>("/api/me/bookings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destId, ...f, date: f.date || null }) }),
    onSuccess: (r, f) => {
      // show it at once from what we just sent (the server confirmed it), then quietly check in the background
      qc.setQueryData<Booking[]>(key, (l) => [...(l ?? []), { id: r.id, kind: f.kind, title: f.title, ref: f.ref, date: f.date || null, link: f.link, note: f.note } as Booking].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999")));
      setForm(null);
      toast("Booking saved");
      qc.invalidateQueries({ queryKey: key });
    },
    onError: (e) => toast(e instanceof Error ? e.message : "Couldn't save"),
  });
  const del = useMutation({
    mutationFn: (id: number) => call(`/api/me/bookings?id=${id}`, { method: "DELETE" }),
    onMutate: (id) => qc.setQueryData<Booking[]>(key, (l) => l?.filter((b) => b.id !== id)),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
    onError: () => toast("Couldn't remove it"),
  });

  const set = (p: Partial<NonNullable<typeof form>>) => setForm((f) => (f ? { ...f, ...p } : f));
  const open = () => gate(WHY, () => setForm({ kind: "flight", title: "", ref: "", date: "", link: "", note: "" }));
  const bookings = list.data ?? [];

  return (
    <div className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold"><Ticket className="size-4 text-primary" /> My bookings for {destName}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Keep tickets, stays and confirmation codes together. Only you can see them.</p>
        </div>
        {!form && <Button size="sm" variant="outline" onClick={open}>{isSignedIn ? <Plus /> : <Lock />} Add booking</Button>}
      </div>

      {form && (
        <form
          className="mt-4 space-y-3 rounded-xl bg-surface-2/50 p-3 sm:p-4"
          onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) { toast("Give the booking a title"); return; } add.mutate(form); }}
        >
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kind of booking">
            {KINDS.map(({ v, label, icon: Icon }) => (
              <button key={v} type="button" role="radio" aria-checked={form.kind === v} onClick={() => set({ kind: v })} className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors", form.kind === v ? "border-primary bg-primary text-primary-foreground" : "border-line bg-surface text-muted-foreground hover:border-primary")}>
                <Icon className="size-3.5" />{label}
              </button>
            ))}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <input aria-label="Title" autoFocus maxLength={80} placeholder="What is it? e.g. IndiGo 6E 234" value={form.title} onChange={(e) => set({ title: e.target.value })} className={cn(field, "sm:col-span-2")} />
            <input aria-label="Confirmation or PNR code" maxLength={40} placeholder="Confirmation or PNR code" value={form.ref} onChange={(e) => set({ ref: e.target.value })} className={field} />
            <input aria-label="Date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} className={field} />
            <input aria-label="Link to the booking" inputMode="url" maxLength={300} placeholder="Link (optional), https://..." value={form.link} onChange={(e) => set({ link: e.target.value })} className={cn(field, "sm:col-span-2")} />
            <input aria-label="Note" maxLength={200} placeholder="Note (optional), like seat or check-in time" value={form.note} onChange={(e) => set({ note: e.target.value })} className={cn(field, "sm:col-span-2")} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={add.isPending}>{add.isPending ? <Loader2 className="tw-spin" /> : <Check />} Save booking</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setForm(null)}><X /> Cancel</Button>
          </div>
        </form>
      )}

      {isSignedIn && list.isPending && <p className="mt-4 text-sm text-muted-foreground">Loading…</p>}
      {isSignedIn && !list.isPending && !bookings.length && !form && <p className="mt-4 rounded-xl bg-surface-2/50 p-4 text-center text-sm text-muted-foreground">Nothing saved for this trip yet.</p>}
      {bookings.length > 0 && (
        <ul className="mt-4 space-y-2">
          {bookings.map((b) => {
            const Icon = KINDS.find((k) => k.v === b.kind)?.icon ?? CircleEllipsis;
            return (
              <li key={b.id} className="flex items-start gap-3 rounded-xl border border-line p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><Icon className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <b className="block text-sm break-words">{b.title}</b>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                    {b.date && <span>{when(b.date)}</span>}
                    {b.ref && <span>Code <b className="font-mono font-semibold tracking-wide text-foreground">{b.ref}</b></span>}
                    {b.link && <a href={b.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">Open <ExternalLink className="size-3" /></a>}
                  </span>
                  {b.note && <span className="mt-1 block text-xs break-words text-muted-foreground italic">{b.note}</span>}
                </span>
                <Button variant="ghost" size="icon-sm" aria-label={`Delete ${b.title}`} onClick={() => del.mutate(b.id)}><Trash2 /></Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
