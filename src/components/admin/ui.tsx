"use client";

import { Loader2 } from "lucide-react";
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