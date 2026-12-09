"use client";

import { trackStep } from "@/lib/track";
import { Check, ClipboardCopy, Link2, Plus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { packingList, packingText } from "@/lib/packing";
import { applyOp, EMPTY_PACK, PackError, type PackData, type PackOp } from "@/lib/pack-share";
import { waUrl } from "@/lib/links";
import { MONTHS } from "@/lib/engine";
import { useAccount } from "@/lib/use-account";
import type { Destination, Group } from "@/lib/types";
import { cn } from "@/lib/utils";
import { WhatsAppIcon } from "./brand-icons";

type Saved = PackData;
const EMPTY: Saved = EMPTY_PACK;
const read = (key: string): Saved => {
  try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<Saved>) }; } catch { return EMPTY; }
};

/**
 * A packing checklist for this trip, made from the place, the month and who is going. Ticks and your own extras are
 * kept on this device for each trip (home city, place and days), so the list is still there when you come back.
 * "Share with the group" turns it into a live list at a link: everyone signed in who opens it ticks the same list, and
 * ticks show up for the others within a few seconds. With `remoteId` this IS that shared list.
 */
export function PackingList({ d, month, days, group, from, remoteId }: { d: Destination; month: number; days: number; group: Group; from: string; remoteId?: string }) {
  const key = `pw-pack:${d.id}:${from}:${days}`;
  const groups = useMemo(() => packingList(d, month, days, group), [d, month, days, group]);
  const { isSignedIn } = useAccount();
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const inFlight = useRef(0);

  useEffect(() => {
    if (remoteId) return;
    setSaved(read(key));
    setReady(true);
  }, [key, remoteId]);

  // the shared list: read it now, then every few seconds while the page is open and visible
  useEffect(() => {
    if (!remoteId) return;
    let live = true;
    const pull = () => {
      if (document.hidden || inFlight.current > 0) return;
      fetch(`/api/pack/${remoteId}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (live && j?.data && inFlight.current === 0) { setSaved(j.data); setReady(true); } })
        .catch(() => {});
    };
    pull();
    const t = setInterval(pull, 6000);
    document.addEventListener("visibilitychange", pull);
    return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", pull); };
  }, [remoteId]);

  /** Every change is one small step applied to the latest list, here at once and on the server for a shared list. */
  const act = (op: PackOp) => {
    let next: Saved;
    try { next = applyOp(saved, op); } catch (e) { if (e instanceof PackError) toast(e.message); return; }
    setSaved(next);
    if (!remoteId) {
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage can be off: the list still works for this visit */ }
      return;
    }
    inFlight.current++;
    fetch(`/api/pack/${remoteId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(op) })
      .then(async (r) => { if (!r.ok) throw new Error(); const j = await r.json(); if (inFlight.current === 1) setSaved(j.data); })
      .catch(() => toast("Couldn't save that change"))
      .finally(() => { inFlight.current--; });
  };
  const reset = () => { setSaved(EMPTY); try { localStorage.setItem(key, JSON.stringify(EMPTY)); } catch { /* ignore */ } };

  const done = new Set(saved.done);
  const total = groups.reduce((n, g) => n + g.items.length, 0) + saved.extra.length;
  const packed = groups.reduce((n, g) => n + g.items.filter((x) => done.has(x.id)).length, 0) + saved.extraDone.filter((e) => saved.extra.includes(e)).length;
  const add = () => {
    const t = draft.trim().slice(0, 60);
    if (t) act({ op: "addExtra", text: t });
    setDraft("");
  };
  const text = () => packingText(`Packing list: ${d.name}, ${days} days in ${MONTHS[month - 1]}`, groups, done, saved.extra);
  const copy = async () => { try { await navigator.clipboard.writeText(text()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } };
  const share = async () => {
    if (!isSignedIn) return void toast("Sign in to share a packing list with your group");
    setSharing(true);
    try {
      const r = await fetch("/api/pack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dest: d.id, from, month, days, group, data: saved }) });
      if (!r.ok) throw new Error();
      const url = `${location.origin}/pack/${(await r.json()).id}`;
      trackStep("pack");
      if (navigator.share) { try { await navigator.share({ title: `Packing for ${d.name}`, url }); return; } catch { /* cancelled: copy instead */ } }
      await navigator.clipboard.writeText(url).catch(() => {});
      toast("Link copied. Anyone signed in who opens it ticks the same list.");
    } catch { toast("Couldn't share the list"); }
    finally { setSharing(false); }
  };
  const row = "flex min-h-9 cursor-pointer items-start gap-2.5 rounded-lg px-1 py-1.5 text-[13px] transition-colors hover:bg-surface-2/60";

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={packed} aria-label="Packed">
          <div className="h-full rounded-full bg-primary transition-[width] duration-300 ease-[var(--ease)]" style={{ width: `${total ? (packed / total) * 100 : 0}%` }} />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">{ready ? packed : 0} of {total} packed</span>
      </div>
      <div className="space-y-4">
        {groups.map((g) => (
          <fieldset key={g.title}>
            <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.title}</legend>
            <ul>
              {g.items.map((x) => (
                <li key={x.id}>
                  <label className={row}>
                    <input type="checkbox" checked={done.has(x.id)} onChange={() => act({ op: "tick", id: x.id, on: !done.has(x.id) })} className="mt-0.5 size-4 shrink-0 accent-[var(--color-primary)]" />
                    <span className={cn("min-w-0", done.has(x.id) && "text-muted-foreground line-through")}>{x.label}{x.note && <span className="block text-[11px] text-muted-foreground no-underline">{x.note}</span>}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
        <fieldset>
          <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{remoteId ? "Added by the group" : "Your extras"}</legend>
          <ul>
            {saved.extra.map((e) => (
              <li key={e} className={cn(row, "items-center")}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                  <input type="checkbox" checked={saved.extraDone.includes(e)} onChange={() => act({ op: "tickExtra", text: e, on: !saved.extraDone.includes(e) })} className="size-4 shrink-0 accent-[var(--color-primary)]" />
                  <span className={cn("min-w-0 break-words", saved.extraDone.includes(e) && "text-muted-foreground line-through")}>{e}</span>
                </label>
                <button type="button" aria-label={`Remove ${e}`} onClick={() => act({ op: "removeExtra", text: e })} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:text-bad"><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
          <form onSubmit={(e) => { e.preventDefault(); add(); }} className="mt-1 flex gap-2">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} placeholder={remoteId ? "Add something for the group" : "Add something of your own"} aria-label="Add your own item" className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-[13px] outline-none focus:border-primary" />
            <button type="submit" disabled={!draft.trim()} aria-label="Add item" className="grid size-9 place-items-center rounded-lg border border-line text-primary transition-colors hover:border-primary disabled:opacity-50"><Plus className="size-4" /></button>
          </form>
        </fieldset>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {!remoteId && <button type="button" onClick={share} disabled={sharing} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 text-[13px] font-medium text-primary transition-colors hover:bg-primary/15 disabled:opacity-60"><Link2 className="size-4" /> {sharing ? "Making the link…" : "Share with the group"}</button>}
        <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium transition-colors hover:border-primary hover:text-primary">{copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />} {copied ? "Copied" : "Copy list"}</button>
        <button type="button" onClick={() => window.open(waUrl(text()), "_blank", "noopener")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium text-whatsapp transition-colors hover:border-whatsapp hover:bg-whatsapp/10"><WhatsAppIcon /> Share on WhatsApp</button>
        {!remoteId && saved.done.length + saved.extra.length > 0 && <button type="button" onClick={reset} className="ml-auto h-9 px-2 text-[13px] text-muted-foreground hover:text-foreground">Reset</button>}
      </div>
    </div>
  );
}
