"use client";

import { ChevronDown, Eye, Pencil, ScrollText, Search, Settings, ShieldCheck, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyState } from "./ui";

interface Row { id: number; at: number; actor: string; action: string; detail: string }
type Kind = "privacy" | "access" | "settings" | "content" | "removed";

/** What sort of change a line is, worked out from its wording, so the log can be filtered and colour-coded. */
const KINDS: Record<Kind, { label: string; icon: typeof Eye; tone: string }> = {
  privacy: { label: "Privacy", icon: Eye, tone: "bg-violet-500/15 text-violet-400" },
  access: { label: "Access", icon: ShieldCheck, tone: "bg-sky-500/15 text-sky-400" },
  settings: { label: "Settings", icon: Settings, tone: "bg-amber-500/15 text-amber-400" },
  content: { label: "Content", icon: Pencil, tone: "bg-emerald-500/15 text-emerald-400" },
  removed: { label: "Deletions", icon: Trash2, tone: "bg-bad/15 text-bad" },
};
const kindOf = (a: string): Kind => {
  const s = a.toLowerCase();
  if (/audit log deleted|cleared|erased|deleted|removed/.test(s)) return "removed";
  if (/journey|reveal|visit|signed-in|viewed a user|exported/.test(s)) return "privacy";
  if (/editor|access|role|staff|admin/.test(s)) return "access";
  if (/setting|email|turned|switch|enable|disable|feature/.test(s)) return "settings";
  return "content";
};

const DAY = 86_400;
const clock = (s: number) => new Date(s * 1000).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dayKey = (s: number) => new Date(s * 1000).toLocaleDateString("en-CA"); // local calendar day
const dayName = (s: number) => {
  const now = Math.floor(Date.now() / 1000);
  if (dayKey(s) === dayKey(now)) return "Today";
  if (dayKey(s) === dayKey(now - DAY)) return "Yesterday";
  return new Date(s * 1000).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
};
const ago = (s: number) => {
  const d = Math.max(0, Math.floor(Date.now() / 1000) - s);
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < DAY) return `${Math.floor(d / 3600)} h ago`;
  return `${Math.floor(d / DAY)} d ago`;
};

/** Admins: who changed which setting, or who got or lost access, and when. Newest first, grouped by day. Can be deleted. */
export function AuditSection() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<Kind | "all">("all");
  const load = () => fetch("/api/admin/audit").then((r) => (r.ok ? r.json() : { rows: [] })).then((j) => setRows(j.rows)).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const wipe = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/audit", { method: "DELETE" });
      if (!r.ok) throw new Error();
      const j = await r.json().catch(() => ({}));
      toast(`Deleted ${j.cleared ?? 0} ${j.cleared === 1 ? "entry" : "entries"}`);
      setQ(""); setKind("all");
      await load();
    } catch { toast("Couldn't delete the log"); }
    setBusy(false);
    setAsk(false);
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: rows?.length ?? 0 };
    for (const r of rows ?? []) c[kindOf(r.action)] = (c[kindOf(r.action)] ?? 0) + 1;
    return c;
  }, [rows]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => (kind === "all" || kindOf(r.action) === kind) && (!needle || `${r.action} ${r.detail} ${r.actor}`.toLowerCase().includes(needle)));
  }, [rows, q, kind]);
  const groups = useMemo(() => {
    const out: { key: string; name: string; items: Row[] }[] = [];
    for (const r of shown) {
      const k = dayKey(r.at);
      const g = out[out.length - 1];
      if (g && g.key === k) g.items.push(r); else out.push({ key: k, name: dayName(r.at), items: [r] });
    }
    return out;
  }, [shown]);

  if (!rows) return <Skeleton className="h-72 rounded-xl" />;
  if (!rows.length) return <div className="rounded-xl border border-line bg-surface"><EmptyState icon={ScrollText} title="Nothing logged yet" text="Changes to settings and access, and anyone looking at private data, will be listed here, with who did it." /></div>;

  const people = new Set(rows.map((r) => r.actor)).size;
  const today = rows.filter((r) => dayKey(r.at) === dayKey(Math.floor(Date.now() / 1000))).length;

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-3 gap-3">
        <Tile label="Entries" value={rows.length} sub="latest, newest first" />
        <Tile label="Today" value={today} sub={today === 1 ? "change" : "changes"} />
        <Tile label="People" value={people} sub={people === 1 ? "made changes" : "made changes"} />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search who, what or why…" aria-label="Search the audit log" className="h-10 w-full rounded-xl border border-line bg-surface pr-9 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60" />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-surface-2"><X className="size-3.5" /></button>}
        </label>
        <button type="button" onClick={() => setAsk(true)} className="inline-flex h-10 items-center gap-2 rounded-xl border border-bad/40 px-3.5 text-sm font-medium text-bad transition-colors hover:bg-bad/10"><Trash2 className="size-4" /> Delete all</button>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by type">
        {(["all", ...(Object.keys(KINDS) as Kind[]).filter((k) => counts[k])] as (Kind | "all")[]).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={cn("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors", kind === k ? "border-primary bg-primary/10 text-primary" : "border-line text-muted-foreground hover:border-primary/40 hover:text-foreground")}>
            {k === "all" ? "All" : KINDS[k].label}<span className="tabular-nums opacity-70">{counts[k] ?? 0}</span>
          </button>
        ))}
      </div>

      {!shown.length ? (
        <div className="rounded-xl border border-line bg-surface"><EmptyState icon={Search} title="No matching entries" text="Try a different word or filter." /></div>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section key={g.key}>
              <h3 className="mb-2 flex items-center gap-3 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{g.name}<span aria-hidden className="h-px flex-1 bg-line" /><span className="font-medium tracking-normal normal-case tabular-nums">{g.items.length}</span></h3>
              <ul className="overflow-hidden rounded-xl border border-line bg-surface">
                {g.items.map((r, i) => {
                  const k = kindOf(r.action), K = KINDS[k];
                  const [first, ...rest] = r.detail.split("\n");
                  return (
                    <li key={r.id} className={cn("flex gap-3 px-4 py-3.5", i > 0 && "border-t border-line", k === "removed" && "bg-bad/[0.04]")}>
                      <span className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-full", K.tone)}><K.icon className="size-4" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <b className={cn("text-sm", k === "removed" && "text-bad")}>{r.action}</b>
                          <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums" title={new Date(r.at * 1000).toLocaleString("en-IN")}>{clock(r.at)} · {ago(r.at)}</span>
                        </div>
                        {first && <p className="mt-0.5 text-sm break-words text-foreground/85">{first}</p>}
                        {rest.length > 0 && <More lines={rest} removed={k === "removed"} />}
                        <p className="mt-2 flex items-center gap-1.5 text-xs leading-none text-muted-foreground">
                          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-surface-2 text-[10px] leading-none font-bold text-foreground/80 uppercase">{r.actor[0] ?? "?"}</span>
                          <span className="min-w-0 truncate">{r.actor}</span>
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={ask}
        busy={busy}
        title="Delete the whole audit log?"
        text="This permanently deletes every entry and cannot be undone. One new line will record that you deleted the log, listing everything that was removed."
        confirmLabel="Delete log"
        onConfirm={wipe}
        onCancel={() => setAsk(false)}
      />
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: number; sub: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4">
      <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
      <b className="mt-1.5 block text-3xl leading-none font-semibold tabular-nums">{value}</b>
      <span className="mt-2 block truncate text-xs text-muted-foreground">{sub}</span>
    </div>
  );
}

/** The extra lines of an entry (for a deleted log, every entry that went), folded away until asked for. */
function More({ lines, removed }: { lines: string[]; removed: boolean }) {
  const [open, setOpen] = useState(false);
  // a line from a deleted log reads "9 Dec 2026, 5:28 pm · Action: detail · by someone"
  const parse = (l: string) => {
    const parts = l.split(" · ");
    const by = parts.length > 2 && parts[parts.length - 1].startsWith("by ") ? parts.pop()!.slice(3) : "";
    const when = parts.length > 1 ? parts.shift()! : "";
    return { when, text: parts.join(" · "), by };
  };
  const noun = removed ? (lines.length === 1 ? "deleted entry" : "deleted entries") : lines.length === 1 ? "more line" : "more lines";
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1 rounded-md py-0.5 text-xs font-medium text-primary transition-colors hover:text-primary/80">
        <ChevronDown className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")} />
        {open ? "Hide" : "Show"} {lines.length} {noun}
      </button>
      <div className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div inert={!open} className="min-h-0 overflow-hidden">
          <ul className="mt-2 max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-surface-2/40">
            {lines.map((l, i) => {
              const { when, text, by } = parse(l);
              return (
                <li key={i} className="px-3 py-2 text-xs">
                  <p className="break-words text-foreground/90">{text}</p>
                  {(when || by) && <p className="mt-0.5 flex flex-wrap gap-x-2 text-muted-foreground">{when && <span className="tabular-nums">{when}</span>}{by && <span className="truncate">by {by}</span>}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
