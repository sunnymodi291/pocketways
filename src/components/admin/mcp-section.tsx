"use client";

import { AlertTriangle, CheckCircle2, ExternalLink, Plug, Trophy, Wrench } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ColumnChart } from "@/components/charts";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { EmptyState, Segmented, StatCard } from "./ui";

interface Cell { day: string; kind: "call" | "fail" | "app"; name: string; n: number }
type Range = "7" | "14" | "30";

const num = (n: number) => n.toLocaleString("en-IN");
const istDay = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(t);
const short = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
/** Our own "Test the connection" button on the setup page: shown, but not counted as a real app. */
const OWN = "Website test";
const label = (name: string) => name.replace(/_/g, " ");

function Bar({ value, max, tone = "bg-primary", children }: { value: number; max: number; tone?: string; children: React.ReactNode }) {
  return (
    <li className="text-sm">
      {children}
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className={cn("h-full rounded-full transition-[width] duration-500", tone)} style={{ width: `${Math.max(3, (value / max) * 100)}%` }} /></div>
    </li>
  );
}

/** The MCP server for AI apps: how many calls it gets, which tools and apps, and how many fail. Counts only, nothing about people. */
export function McpSection() {
  const [cells, setCells] = useState<Cell[] | null>(null);
  const [range, setRange] = useState<Range>("14");
  const load = useCallback(() => {
    fetch("/api/admin/mcp").then((r) => (r.ok ? r.json() : { cells: [] })).then((j) => setCells(j.cells)).catch(() => setCells([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const d = useMemo(() => {
    if (!cells) return null;
    const days = Number(range);
    const list = Array.from({ length: days }, (_, i) => istDay(Date.now() - (days - 1 - i) * 86_400_000));
    const from = list[0];
    const inRange = cells.filter((c) => c.day >= from);
    const sum = (f: (c: Cell) => boolean) => inRange.filter(f).reduce((a, c) => a + c.n, 0);
    const calls = sum((c) => c.kind === "call"), fails = sum((c) => c.kind === "fail");
    const today = istDay(Date.now());
    const perTool = new Map<string, { calls: number; fails: number }>();
    const perApp = new Map<string, number>();
    for (const c of inRange) {
      if (c.kind === "app") { perApp.set(c.name, (perApp.get(c.name) ?? 0) + c.n); continue; }
      const t = perTool.get(c.name) ?? { calls: 0, fails: 0 };
      t[c.kind === "call" ? "calls" : "fails"] += c.n; perTool.set(c.name, t);
    }
    const tools = [...perTool].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.calls - a.calls);
    const apps = [...perApp].map(([name, n]) => ({ name, n })).sort((a, b) => (a.name === OWN ? 1 : b.name === OWN ? -1 : b.n - a.n));
    return {
      list, calls, fails, tools, apps,
      today: sum((c) => c.kind === "call" && c.day === today),
      connections: apps.filter((a) => a.name !== OWN).reduce((a, x) => a + x.n, 0),
      perDay: list.map((day) => ({ label: short(day), n: inRange.filter((c) => c.kind === "call" && c.day === day).reduce((a, c) => a + c.n, 0) })),
      ever: cells.length > 0,
    };
  }, [cells, range]);

  if (!d) return <div className="space-y-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-44 w-full" /></div>;
  if (!d.ever) {
    return <EmptyState icon={Plug} title="No AI app has used the server yet" text="When someone connects Pocketways in Claude, Cursor, VS Code or another app and asks a question, the calls show up here." action={<Link href="/mcp" target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">Open the setup page <ExternalLink className="size-3.5" /></Link>} />;
  }
  const okPct = d.calls ? Math.round(((d.calls - d.fails) / d.calls) * 100) : null;
  const maxTool = Math.max(1, ...d.tools.map((t) => t.calls));
  const maxApp = Math.max(1, ...d.apps.map((a) => a.n));
  const top = d.tools[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Period" value={range} onChange={setRange} options={[{ value: "7", label: "7 days" }, { value: "14", label: "14 days" }, { value: "30", label: "30 days" }]} />
        <div className="flex items-center gap-2">
          <Link href="/mcp" target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:border-primary hover:text-primary">Setup page <ExternalLink className="size-3.5" /></Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Wrench} label="Tool calls" value={num(d.calls)} note={`${num(d.today)} today`} />
        <StatCard icon={okPct !== null && okPct < 90 ? AlertTriangle : CheckCircle2} label="Worked" value={okPct === null ? "–" : `${okPct}%`} note={d.calls ? `${num(d.fails)} failed of ${num(d.calls)}` : "no calls yet"} />
        <StatCard icon={Plug} label="Apps connected" value={num(d.connections)} note="times an app said hello" />
        <StatCard icon={Trophy} label="Most used tool" value={<span className="text-xl leading-tight">{top ? label(top.name) : "–"}</span>} note={top ? `${num(top.calls)} calls` : "nothing yet"} />
      </div>

      <section className="rounded-xl border border-line bg-surface p-4">
        <h3 className="text-sm font-semibold">Calls per day</h3>
        {d.calls ? (
          <div className="mt-3"><ColumnChart height={128} unit="calls" data={d.perDay} /></div>
        ) : (
          <p className="mt-3 rounded-lg bg-surface-2 px-3 py-6 text-center text-sm text-muted-foreground">No tool calls in the last {range} days. Apps have connected, but nobody has asked a question yet.</p>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold">Tools</h3>
          {d.tools.length ? (
            <ul className="mt-3 space-y-3">
              {d.tools.map((t) => (
                <Bar key={t.name} value={t.calls} max={maxTool}>
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="font-medium">{label(t.name)}</b>
                    <span className="tabular-nums text-muted-foreground">{num(t.calls)}{t.fails ? <span className="ml-2 text-bad">{num(t.fails)} failed</span> : null}</span>
                  </div>
                </Bar>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-muted-foreground">No calls in this period.</p>}
          <p className="mt-4 text-xs text-muted-foreground">A failed call is usually a place name the server did not know. The answer then lists the closest names so the assistant can retry.</p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-4">
          <h3 className="text-sm font-semibold">Apps that connected</h3>
          {d.apps.length ? (
            <ul className="mt-3 space-y-3">
              {d.apps.map((a) => (
                <Bar key={a.name} value={a.n} max={maxApp} tone={a.name === OWN ? "bg-muted-foreground/40" : "bg-primary"}>
                  <div className="flex items-baseline justify-between gap-3">
                    <b className={cn("font-medium", a.name === OWN && "text-muted-foreground")}>{a.name}{a.name === OWN ? <span className="ml-2 text-xs font-normal">the test button on the setup page, not counted above</span> : null}</b>
                    <span className="tabular-nums text-muted-foreground">{num(a.n)}</span>
                  </div>
                </Bar>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-muted-foreground">No connections in this period.</p>}
          <p className="mt-4 text-xs text-muted-foreground">Grouped by the app’s own name. Nothing about the person is kept: no address, no question and no trip details.</p>
        </section>
      </div>
    </div>
  );
}
