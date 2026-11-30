"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Tone = "good" | "warn" | "bad" | "muted" | "primary";
const TONE: Record<Tone, string> = {
  good: "bg-good/15 text-good", warn: "bg-warn/15 text-warn", bad: "bg-bad/15 text-bad", muted: "bg-surface-2 text-muted-foreground", primary: "bg-primary/15 text-primary",
};

export function Badge({ tone = "muted", children, className, title }: { tone?: Tone; children: React.ReactNode; className?: string; title?: string }) {
  return <span title={title} className={cn("inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold whitespace-nowrap", TONE[tone], className)}>{children}</span>;
}

export function StatCard({ icon: Icon, label, value, note, onClick }: { icon: React.ElementType; label: string; value: React.ReactNode; note?: React.ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <span className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
        <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
      </span>
      <b className="mt-2 block text-3xl leading-none font-semibold tabular-nums">{value}</b>
      {note && <span className="mt-2 block text-xs text-muted-foreground">{note}</span>}
    </>
  );
  const cls = "rounded-xl border border-line bg-surface p-4 text-left";
  return onClick ? <button type="button" onClick={onClick} className={cn(cls, "transition-colors hover:border-primary")}>{body}</button> : <div className={cls}>{body}</div>;
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: React.ElementType; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="grid place-items-center gap-2 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-muted-foreground"><Icon className="size-6" /></span>
      <b className="text-sm font-semibold">{title}</b>
      {text && <p className="max-w-sm text-sm text-muted-foreground">{text}</p>}
      {action}
    </div>
  );
}

/** A yes/no question in a dialog, instead of the browser's plain confirm box. */
export function ConfirmDialog({ open, title, text, confirmLabel = "Delete", danger = true, busy, onConfirm, onCancel }: {
  open: boolean; title: string; text: React.ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={onConfirm} disabled={busy} className={cn(danger && "bg-bad text-white hover:bg-bad/90")}>
            {busy && <Loader2 className="animate-spin" />} {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const M = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
/** Twelve small cells, one per month: green = best, red = avoid. */
export function MonthStrip({ best = [], avoid = [] }: { best?: unknown; avoid?: unknown }) {
  const b = Array.isArray(best) ? (best as number[]) : [], a = Array.isArray(avoid) ? (avoid as number[]) : [];
  return (
    <span className="inline-flex gap-px" role="img" aria-label={`Best months: ${b.join(", ") || "none set"}`}>
      {M.map((m, i) => (
        <span key={i} className={cn("grid size-4 place-items-center rounded-[3px] text-[9px] font-semibold", b.includes(i + 1) ? "bg-good/25 text-good" : a.includes(i + 1) ? "bg-bad/20 text-bad" : "bg-surface-2 text-muted-foreground/60")}>{m}</span>
      ))}
    </span>
  );
}

/** A tiny bar chart. */
export function Bars({ values, labels }: { values: number[]; labels?: string[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-28 items-end gap-2" role="img" aria-label={`Values: ${values.join(", ")}`}>
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[11px] font-medium tabular-nums text-muted-foreground">{v}</span>
          <span className="w-full rounded-t-md bg-primary/80 transition-all" style={{ height: `${Math.max(4, (v / max) * 72)}px`, opacity: v ? 1 : 0.25 }} />
          {labels && <span className="text-[10px] text-muted-foreground">{labels[i]}</span>}
        </div>
      ))}
    </div>
  );
}
/**
 * A row of options in one rounded track, like a switch with several positions. A filled pill glides to the chosen
 * option and stretches to its width. On a narrow screen the row scrolls sideways instead of breaking onto several lines.
 */
export function Segmented<T extends string>({ value, onChange, options, label, className }: {
  value: T; onChange: (v: T) => void; label: string; className?: string;
  options: { value: T; label: string; badge?: number }[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  const [glide, setGlide] = useState(false); // only glide after the first placement, so it does not fly in on load
  const index = options.findIndex((o) => o.value === value);
  const count = options.length;

  useEffect(() => {
    const measure = () => { const el = els.current[index]; if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth }); };
    measure();
    const raf = requestAnimationFrame(() => setGlide(true));
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [index, count]);

  return (
    <div ref={box} role="radiogroup" aria-label={label}
      className={cn("relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-xl border border-line bg-surface-2/60 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {pill && <span aria-hidden className={cn("pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-primary shadow-sm", glide && "transition-[transform,width] duration-300 ease-[var(--ease)]")} style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={(el) => { els.current[i] = el; }} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn("relative z-10 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap transition-[color,transform] duration-200 active:scale-95", on ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            <span className={cn("inline-block transition-transform duration-300 ease-[var(--ease)]", on && "scale-105")}>{o.label}</span>
            {o.badge !== undefined && o.badge > 0 && <span className={cn("rounded-full px-1.5 text-[10px] leading-4 tabular-nums transition-colors", on ? "bg-primary-foreground/25" : "bg-warn/20 text-warn")}>{o.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}