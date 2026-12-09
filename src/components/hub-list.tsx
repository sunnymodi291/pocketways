"use client";

import { ArrowLeft, Backpack, CalendarDays, Check, MapPin, MessageCircle, Pencil, Plus, Receipt, Trash2, Users, Vote } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { destOf, originOf } from "@/lib/engine";
import type { MyHub } from "@/lib/hub-server";
import { cn } from "@/lib/utils";
import { WhatsAppIcon } from "./brand-icons";
import { Header } from "./header";
import { DestIcon } from "./kit";
import { SiteFooter } from "./site-footer";

const day = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const STEPS = [
  { icon: MessageCircle, t: "Share one link", d: "Send it on WhatsApp. Friends need no account." },
  { icon: Vote, t: "Friends vote", d: "One tap on the places and dates they like." },
  { icon: MapPin, t: "Lock the winners", d: "You pick the place and dates when it is clear." },
  { icon: Backpack, t: "Pack and split", d: "A shared packing list and cost sheet, same page." },
];

/** The group trips you started. */
export function HubList() {
  const [hubs, setHubs] = useState<MyHub[] | null>(null);
  useEffect(() => { fetch("/api/me/hubs", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { hubs: [] })).then((j) => setHubs(j.hubs)).catch(() => setHubs([])); }, []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const rename = async (h: MyHub) => {
    const title = draft.trim();
    setEditing(null);
    if (!title || title === h.title) return;
    setHubs((l) => l && l.map((x) => (x.id === h.id ? { ...x, title } : x)));
    const r = await fetch(`/api/hub/${h.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) });
    if (r.ok) toast("Trip renamed"); else { toast("Couldn't rename the trip"); setHubs((l) => l && l.map((x) => (x.id === h.id ? { ...x, title: h.title } : x))); }
  };
  const remove = async (h: MyHub) => {
    if (!confirm(`Delete "${h.title}"? Votes and links are lost for everyone.`)) return;
    const before = hubs;
    setHubs((l) => l && l.filter((x) => x.id !== h.id));
    toast("Trip deleted");
    const r = await fetch(`/api/hub/${h.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setHubs(before); toast("Couldn't delete the trip"); }
  };
  const start = (
    <Link href="/hub/new" className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"><Plus className="size-4" /> Start a group trip</Link>
  );
  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[1000px] px-4 pt-[92px] pb-16">
        <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Pocketways</Link>
        <div className="rounded-2xl border border-line bg-gradient-to-br from-primary/[0.12] via-surface to-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[56ch]">
              <h1 className="text-[clamp(1.7rem,4vw,2.5rem)] leading-tight font-semibold tracking-tight">Group trips</h1>
              <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">Stop the endless group chat. One link for the whole gang to decide where and when, then pack and split costs in one place.</p>
            </div>
            {start}
          </div>
          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.t} className="rounded-xl border border-line bg-surface/70 p-3.5">
                <div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-lg bg-primary/15 text-primary"><s.icon className="size-4" /></span><span className="text-xs font-semibold text-muted-foreground tabular-nums">Step {i + 1}</span></div>
                <b className="mt-2 block text-sm">{s.t}</b>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-8 mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Your trips{hubs?.length ? <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">{hubs.length}</span> : null}</h2>
        </div>

        {hubs === null ? (
          <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-44 rounded-xl" /><Skeleton className="h-44 rounded-xl" /></div>
        ) : !hubs.length ? (
          <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Users className="size-6" /></span>
            <b className="mt-3 block text-lg">No group trips yet</b>
            <p className="mx-auto mt-1 mb-5 max-w-[42ch] text-sm text-muted-foreground">Pick a few places, add some dates, and share the link. Votes come in live.</p>
            {start}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {hubs.map((h) => {
              const d = h.dest ? destOf(h.dest) : undefined;
              const pct = Math.round((h.progress.done / h.progress.of) * 100);
              const chips: [string, boolean, typeof MapPin][] = [["Place", h.progress.place, MapPin], ...(h.progress.of === 4 ? ([["Dates", h.progress.dates, CalendarDays]] as [string, boolean, typeof MapPin][]) : []), ["Packing", h.progress.packing, Backpack], ["Costs", h.progress.costs, Receipt]];
              return (
                <div key={h.id} className="group relative flex flex-col rounded-2xl border border-line bg-surface p-4 transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md">
                  {editing !== h.id && <Link href={`/hub/${h.id}`} aria-label={`Open ${h.title}`} className="absolute inset-0 z-0 rounded-2xl" />}
                  <div className="pointer-events-none relative flex items-start gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10">{d ? <DestIcon d={d} className="size-5" /> : <MapPin className="size-5 text-primary" />}</span>
                    <div className="min-w-0 flex-1">
                      {editing === h.id ? (
                        <input autoFocus value={draft} maxLength={60} onChange={(e) => setDraft(e.target.value)} onBlur={() => rename(h)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(h.title); setEditing(null); } }} aria-label="Trip name" className="pointer-events-auto h-8 w-full rounded-lg border border-primary/60 bg-surface-2/60 px-2 text-base font-semibold outline-none" />
                      ) : <b className="block truncate text-base group-hover:text-primary">{h.title}</b>}
                      <p className="truncate text-sm text-muted-foreground">{d ? d.name : `${h.options} ${h.options === 1 ? "place" : "places"} to choose from`}{originOf(h.from) ? ` · from ${originOf(h.from)!.name}` : ""}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium tabular-nums"><Users className="size-3.5" /> {h.voters}</span>
                  </div>
                  <p className="pointer-events-none relative mt-3 inline-flex items-center gap-1.5 text-sm"><CalendarDays className="size-4 text-muted-foreground" />{h.dates ? `${day(h.dates.start)}${h.dates.end !== h.dates.start ? ` to ${day(h.dates.end)}` : ""}` : <span className="text-muted-foreground">Dates not locked yet</span>}</p>
                  <div className="pointer-events-none relative mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full transition-[width] duration-500", pct === 100 ? "bg-good" : "bg-primary")} style={{ width: `${pct}%` }} /></div>
                  <div className="relative mt-3 flex items-end justify-between gap-2">
                    <div className="pointer-events-none flex flex-wrap gap-1.5">
                      {chips.map(([l, done, Icon]) => (
                        <span key={l} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", done ? "border-good/40 bg-good/10 text-good" : "border-line text-muted-foreground")}>{done ? <Check className="size-3" /> : <Icon className="size-3" />} {l}</span>
                      ))}
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => { setDraft(h.title); setEditing(h.id); }} aria-label={`Rename ${h.title}`} title="Rename" className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-2 hover:text-primary"><Pencil className="size-4" /></button>
                      <button type="button" onClick={() => remove(h)} aria-label={`Delete ${h.title}`} title="Delete" className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-bad/10 hover:text-bad"><Trash2 className="size-4" /></button>
                    </div>
                  </div>
                </div>
              );
            })}
            <Link href="/hub/new" className="grid min-h-44 place-items-center rounded-2xl border border-dashed border-line p-4 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/60 hover:text-primary"><span className="inline-flex items-center gap-2"><Plus className="size-4" /> Start another trip</span></Link>
          </div>
        )}
        <p className="mt-6 inline-flex items-center gap-1.5 text-xs text-muted-foreground"><WhatsAppIcon className="size-3.5" /> Open a trip to get its WhatsApp invite link.</p>
      </main>
      <SiteFooter />
    </>
  );
}
