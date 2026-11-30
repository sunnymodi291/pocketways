"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * A list of short texts, one row each: type in a row, press Enter for the next one, reorder with the arrows, remove
 * with the cross. Pasting several lines splits them into rows. Empty rows are dropped when saving.
 */
export function ListEditor({ id, value, onChange, placeholder, rec, badge, bad, focusToken, rowPlaceholders }: {
  id: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; rec?: [number, number];
  /** move the cursor to this row whenever `n` changes (used when a row is added from outside) */ focusToken?: { row: number; n: number };
  /** an example for a specific empty row */ rowPlaceholders?: Record<number, string>;
  /** a small label for a row, such as veg or non-veg */ badge?: (text: string) => React.ReactNode; bad?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { if (focusToken) requestAnimationFrame(() => refs.current[focusToken.row]?.focus()); }, [focusToken]);
  const rows = value.length ? value : [""];
  const count = value.filter((s) => s.trim()).length;
  const set = (i: number, v: string) => onChange(rows.map((r, j) => (j === i ? v : r)));
  const focus = (i: number) => requestAnimationFrame(() => refs.current[i]?.focus());
  const add = (at = rows.length) => { onChange([...rows.slice(0, at), "", ...rows.slice(at)]); focus(at); };
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));
  const move = (i: number, d: -1 | 1) => { const n = [...rows]; [n[i], n[i + d]] = [n[i + d], n[i]]; onChange(n); };
  const state = rec ? (count < rec[0] ? "few" : count > rec[1] ? "many" : "good") : "good";

  return (
    <div>
      <ol className="space-y-1.5">
        {rows.map((r, i) => (
          <li key={i} className="group flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
            <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{i + 1}</span>
            <input id={i === 0 ? id : undefined} ref={(el) => { refs.current[i] = el; }} value={r} placeholder={rowPlaceholders?.[i] ?? (i === 0 ? placeholder : undefined)} aria-label={`Item ${i + 1}`} aria-invalid={bad && !r.trim()}
              onChange={(e) => set(i, e.target.value)}
              onPaste={(e) => {
                const lines = e.clipboardData.getData("text").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
                if (lines.length > 1) { e.preventDefault(); onChange([...rows.slice(0, i), ...(r.trim() ? [r] : []), ...lines, ...rows.slice(i + 1)]); }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); if (r.trim()) add(i + 1); }
                else if (e.key === "Backspace" && !r && rows.length > 1) { e.preventDefault(); remove(i); focus(Math.max(0, i - 1)); }
              }}
              className={cn("h-9 min-w-[9rem] flex-1 rounded-lg border border-line bg-surface-2 px-2.5 text-sm outline-none transition-colors focus:border-primary", bad && !r.trim() && "border-bad")} />
            {badge && r.trim() && <span className="shrink-0">{badge(r)}</span>}
            <span className="flex shrink-0 items-center opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move item ${i + 1} up`} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground disabled:opacity-30"><ArrowUp className="size-3.5" /></button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move item ${i + 1} down`} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground disabled:opacity-30"><ArrowDown className="size-3.5" /></button>
              <button type="button" onClick={() => remove(i)} aria-label={`Remove item ${i + 1}`} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-bad"><X className="size-3.5" /></button>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-6">
        <button type="button" onClick={() => add()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-line px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary"><Plus className="size-3.5" /> Add another</button>
        {rec && (
          <span className={cn("text-[11px]", state === "good" ? "text-good" : state === "few" ? "text-warn" : "text-muted-foreground")}>
            {count} added · {state === "good" ? "good amount" : state === "few" ? `aim for ${rec[0]} to ${rec[1]}` : `${rec[1]} is plenty`}
          </span>
        )}
      </div>
    </div>
  );
}