"use client";

import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { Dropdown } from "@/components/kit";
import { ColumnChart } from "@/components/charts";
import { useGlide } from "@/lib/use-glide";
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

/** The Refresh button used across the admin pages: an outlined button whose icon spins while it works. */
export function RefreshButton({ onClick, busy, className }: { onClick: () => void; busy?: boolean; className?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} aria-label="Refresh this page" className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium text-muted-foreground transition-colors duration-200 hover:border-primary hover:text-primary disabled:opacity-60", className)}>
      <RefreshCw className={cn("size-3.5", busy && "animate-spin")} />Refresh
    </button>
  );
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

/** A small column chart (drawn with Recharts). */
export function Bars({ values, labels }: { values: number[]; labels?: string[] }) {
  return <ColumnChart height={112} data={values.map((n, i) => ({ label: labels?.[i] ?? String(i + 1), n }))} />;
}
/**
 * A row of options in one rounded track, like a switch with several positions. A filled pill glides to the chosen
 * option and stretches to its width. On a narrow screen the row scrolls sideways instead of breaking onto several lines.
 */
export function Segmented<T extends string>({ value, onChange, options, label, className, fill, badgeTone = "warn" }: {
  value: T; onChange: (v: T) => void; label: string; className?: string;
  /** spread the options evenly across the full width */ fill?: boolean;
  /** colour of the little count beside an option that is not selected */ badgeTone?: "warn" | "primary";
  options: { value: T; label: string; badge?: number }[];
}) {
  const { box, item, marker: pill, glide } = useGlide(options.findIndex((o) => o.value === value), options.length);

  return (
    <div ref={box} role="radiogroup" aria-label={label}
      className={cn("relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-xl border border-line bg-surface-2/60 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}>
      {pill && <span aria-hidden className={cn("pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg bg-primary shadow-sm", glide && "transition-[transform,width] duration-300 ease-[var(--ease)]")} style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.value} ref={item(i)} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn("relative z-10 inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap", "transition-[color,transform] duration-200 active:scale-95", fill ? "min-w-0 flex-1 justify-center" : "shrink-0", on ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            <span className={cn("inline-block transition-transform duration-300 ease-[var(--ease)]", on && "scale-105")}>{o.label}</span>
            {o.badge !== undefined && o.badge > 0 && <span className={cn("rounded-full px-1.5 text-[10px] leading-4 tabular-nums transition-colors", on ? "bg-primary-foreground/25" : badgeTone === "primary" ? "bg-primary/20 text-primary" : "bg-warn/20 text-warn")}>{o.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
/**
 * The page controls under every admin list: what is shown, how many rows a page, and previous / next. One component so
 * every list looks and works the same.
 */
export function Pagination({ page, size, total, sizes = [10, 25, 50, 100], onPage, onSize, busy, summary, label = "Rows", className }: {
  page: number; size: number; total: number; sizes?: number[]; onPage: (p: number) => void; onSize: (n: number) => void; busy?: boolean; summary?: React.ReactNode; label?: string; className?: string;
}) {
  const last = Math.max(1, Math.ceil(total / size));
  const cur = Math.min(page, last);
  return (
    <nav aria-label="Pages" className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-line px-3 py-2.5 text-xs text-muted-foreground", className)}>
      <span className="tabular-nums">{summary ?? (total ? `Showing ${(cur - 1) * size + 1}–${Math.min(cur * size, total)} of ${total.toLocaleString("en-IN")}` : "Nothing to show")}</span>
      <span className="flex items-center gap-2">
        <span className="flex items-center gap-1.5">{label}
          <span className="w-[4.5rem]"><Dropdown label={`${label} per page`} value={String(size)} onChange={(v) => onSize(Number(v))} options={sizes.map((n) => ({ v: String(n), label: String(n) }))} triggerClassName="h-8 bg-surface-2 px-2.5 text-xs" /></span>
        </span>
        <Button type="button" variant="outline" size="sm" disabled={cur <= 1 || busy} onClick={() => onPage(cur - 1)} aria-label="Previous page"><ChevronLeft /></Button>
        <span className="min-w-16 text-center tabular-nums">Page {cur} of {last}</span>
        <Button type="button" variant="outline" size="sm" disabled={cur >= last || busy} onClick={() => onPage(cur + 1)} aria-label="Next page"><ChevronRight /></Button>
      </span>
    </nav>
  );
}

/**
 * The picture for an empty list, the usual dashboard way.
 * "data": an open, empty box, for when there is nothing yet. "results": a page with a magnifier, for when a search or filter found nothing.
 */
export function EmptyArt({ kind = "data", className }: { kind?: "data" | "results"; className?: string }) {
  return (
    <svg viewBox="0 0 200 160" role="img" aria-label={kind === "data" ? "No data" : "No results found"} className={cn("h-32 w-40", className)} fill="none">
      <ellipse cx="100" cy="140" rx="62" ry="9" className="fill-surface-2" />
      {kind === "data" ? (
        <g strokeLinejoin="round" strokeLinecap="round">
          <path d="M44 84 62 50h76l18 34z" className="fill-surface-2 stroke-line" strokeWidth="3" />
          <path d="M44 84h34l6 12h32l6-12h34v40a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z" className="fill-surface stroke-line" strokeWidth="3" />
          <path d="M100 18v22M82 24l-6 14M118 24l6 14" className="stroke-primary" strokeWidth="4" />
        </g>
      ) : (
        <g strokeLinejoin="round" strokeLinecap="round">
          <rect x="52" y="22" width="84" height="104" rx="10" className="fill-surface stroke-line" strokeWidth="3" />
          <path d="M68 46h40M68 62h52M68 78h30" className="stroke-surface-2" strokeWidth="8" />
          <circle cx="132" cy="98" r="22" className="fill-surface stroke-primary" strokeWidth="5" />
          <path d="M148 114l18 18" className="stroke-primary" strokeWidth="7" />
          <path d="M123 98h18" className="stroke-primary" strokeWidth="4" />
        </g>
      )}
    </svg>
  );
}
