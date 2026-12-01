"use client";

import { Check, ClipboardCopy, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { packingList, packingText } from "@/lib/packing";
import { waUrl } from "@/lib/links";
import { MONTHS } from "@/lib/engine";
import type { Destination, Group } from "@/lib/types";
import { cn } from "@/lib/utils";
import { WhatsAppIcon } from "./brand-icons";

interface Saved { done: string[]; extra: string[]; extraDone: string[] }
const EMPTY: Saved = { done: [], extra: [], extraDone: [] };
const read = (key: string): Saved => {
  try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<Saved>) }; } catch { return EMPTY; }
};

/**
 * A packing checklist for this trip, made from the place, the month and who is going. Ticks and your own extras are
 * kept on this device for each trip (home city, place and days), so the list is still there when you come back.
 */
export function PackingList({ d, month, days, group, from }: { d: Destination; month: number; days: number; group: Group; from: string }) {
  const key = `pw-pack:${d.id}:${from}:${days}`;
  const groups = useMemo(() => packingList(d, month, days, group), [d, month, days, group]);
  const [saved, setSaved] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => { setSaved(read(key)); setReady(true); }, [key]);
  const update = (next: Saved) => {
    setSaved(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage can be off: the list still works for this visit */ }
  };
  const done = new Set(saved.done);
  const total = groups.reduce((n, g) => n + g.items.length, 0) + saved.extra.length;
  const packed = groups.reduce((n, g) => n + g.items.filter((x) => done.has(x.id)).length, 0) + saved.extraDone.filter((e) => saved.extra.includes(e)).length;
  const toggle = (id: string) => update({ ...saved, done: done.has(id) ? saved.done.filter((x) => x !== id) : [...saved.done, id] });
  const toggleExtra = (e: string) => update({ ...saved, extraDone: saved.extraDone.includes(e) ? saved.extraDone.filter((x) => x !== e) : [...saved.extraDone, e] });
  const add = () => {
    const t = draft.trim().slice(0, 60);
    if (t && !saved.extra.includes(t) && saved.extra.length < 30) update({ ...saved, extra: [...saved.extra, t] });
    setDraft("");
  };
  const text = () => packingText(`Packing list: ${d.name}, ${days} days in ${MONTHS[month - 1]}`, groups, done, saved.extra);
  const copy = async () => { try { await navigator.clipboard.writeText(text()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } };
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
                    <input type="checkbox" checked={done.has(x.id)} onChange={() => toggle(x.id)} className="mt-0.5 size-4 shrink-0 accent-[var(--color-primary)]" />
                    <span className={cn("min-w-0", done.has(x.id) && "text-muted-foreground line-through")}>{x.label}{x.note && <span className="block text-[11px] text-muted-foreground no-underline">{x.note}</span>}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
        <fieldset>
          <legend className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your extras</legend>
          <ul>
            {saved.extra.map((e) => (
              <li key={e} className={cn(row, "items-center")}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                  <input type="checkbox" checked={saved.extraDone.includes(e)} onChange={() => toggleExtra(e)} className="size-4 shrink-0 accent-[var(--color-primary)]" />
                  <span className={cn("min-w-0 break-words", saved.extraDone.includes(e) && "text-muted-foreground line-through")}>{e}</span>
                </label>
                <button type="button" aria-label={`Remove ${e}`} onClick={() => update({ ...saved, extra: saved.extra.filter((x) => x !== e), extraDone: saved.extraDone.filter((x) => x !== e) })} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:text-bad"><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
          <form onSubmit={(e) => { e.preventDefault(); add(); }} className="mt-1 flex gap-2">
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} placeholder="Add something of your own" aria-label="Add your own item" className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 text-[13px] outline-none focus:border-primary" />
            <button type="submit" disabled={!draft.trim()} aria-label="Add item" className="grid size-9 place-items-center rounded-lg border border-line text-primary transition-colors hover:border-primary disabled:opacity-50"><Plus className="size-4" /></button>
          </form>
        </fieldset>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium transition-colors hover:border-primary hover:text-primary">{copied ? <Check className="size-4" /> : <ClipboardCopy className="size-4" />} {copied ? "Copied" : "Copy list"}</button>
        <button type="button" onClick={() => window.open(waUrl(text()), "_blank", "noopener")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium text-whatsapp transition-colors hover:border-whatsapp hover:bg-whatsapp/10"><WhatsAppIcon /> Share on WhatsApp</button>
        {saved.done.length + saved.extra.length > 0 && <button type="button" onClick={() => update(EMPTY)} className="ml-auto h-9 px-2 text-[13px] text-muted-foreground hover:text-foreground">Reset</button>}
      </div>
    </div>
  );
}
