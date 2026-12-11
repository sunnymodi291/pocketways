"use client";

import { ChartNoAxesColumn } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Area, AreaChart, Bar, BarChart, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";

/**
 * The app's charts, drawn with Recharts (free, MIT licence). Every chart takes its colour from the text colour of its
 * wrapper (`tone`, e.g. "text-primary"), so it follows the light and dark themes with no extra setup.
 */

export interface Point { label: string; n: number }

/** Charts glide to new numbers when a filter changes, unless the device asks for less motion. */
export const anim = () => ({ isAnimationActive: typeof window === "undefined" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches, animationDuration: 450, animationEasing: "ease-out" as const });

/** What every chart shows when there is nothing to draw for the chosen range or filter. */
export function NoData({ text = "Try a longer time range or another filter.", height, className }: { text?: string; height?: number; className?: string }) {
  return (
    <div className={cn("grid w-full place-items-center content-center gap-1 text-center", className)} style={height ? { minHeight: height } : undefined} role="img" aria-label="No data found">
      <span className="grid size-10 place-items-center rounded-xl bg-surface-2 text-muted-foreground"><ChartNoAxesColumn className="size-5" /></span>
      <b className="text-sm font-semibold text-foreground">No data found</b>
      <p className="max-w-xs text-xs text-muted-foreground">{text}</p>
    </div>
  );
}

/**
 * Hands back the same array while its contents are unchanged. A parent that rebuilds the data on every render would
 * otherwise make the chart play its animation again each time, which looks like it loading several times.
 */
function useSame<T>(value: T): T {
  const last = useRef(value);
  if (last.current !== value && JSON.stringify(last.current) !== JSON.stringify(value)) last.current = value;
  return last.current;
}

const TICK = { fontSize: 10, fill: "var(--muted-foreground)" };

/** The small card that follows the pointer. */
function Tip({ active, payload, label, unit }: { active?: boolean; payload?: { value?: number; payload?: { label?: string; name?: string } }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md">
      <span className="block text-muted-foreground">{p.payload?.label ?? p.payload?.name ?? label}</span>
      <b className="tabular-nums">{p.value}</b>{unit ? ` ${unit}` : ""}
    </div>
  );
}

const describe = (data: Point[], unit?: string) => {
  const max = Math.max(0, ...data.map((d) => d.n));
  const shown = data.filter((d) => d.n).map((d) => `${d.label}: ${d.n}`).join(", ");
  return `Highest ${max}${unit ? " " + unit : ""}. ${shown || "All zero"}`;
};

/** Columns, one per point. Used for counts per day, per week or per weekday. */
export function ColumnChart({ data: raw, tone = "text-primary", unit, height = 128, fills, mark, outline, bare, className }: { /** no day labels under the columns, for a small chart inside a card */ bare?: boolean; data: Point[]; tone?: string; unit?: string; height?: number; /** columns that stand out at full strength; the rest are softened */ mark?: number[]; /** one column to ring */ outline?: number; /** a fill class per column (like "fill-good"), to colour some columns differently */ fills?: string[]; className?: string }) {
  const data = useSame(raw);
  const max = Math.max(0, ...data.map((d) => d.n));
  const [hot, setHot] = useState<number | null>(null); // the column under the pointer
  if (!bare && max <= 0) return <NoData height={height} className={className} />;
  return (
    <div className={cn("w-full", tone, className)} style={{ height }} role="img" aria-label={describe(data, unit)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="3%">
          <XAxis dataKey="label" hide={bare} tickLine={false} axisLine={false} tick={TICK} interval="preserveStartEnd" minTickGap={18} height={bare ? 0 : 20} />
          <Tooltip cursor={false} content={<Tip unit={unit} />} />
          <Bar dataKey="n" radius={[3, 3, 0, 0]} {...anim()} minPointSize={max ? 2 : 0} onMouseEnter={(_, i) => setHot(i)} onMouseLeave={() => setHot(null)}>
            {data.map((d, i) => <Cell key={i} className={fills?.[i]} fill={fills?.[i] ? undefined : "currentColor"} fillOpacity={hot === null ? (mark && !mark.includes(i) ? 0.45 : d.n ? 1 : 0.2) : hot === i ? 1 : 0.35} stroke={outline === i ? "var(--foreground)" : "none"} strokeWidth={outline === i ? 2 : 0} style={{ transition: "fill-opacity 120ms" }} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A line over time with a soft shade under it, in the chart's own colour, and a dot that follows the pointer. Reads better than columns when there are many days. */
export function TrendChart({ data: raw, tone = "text-primary", unit, height = 128, className }: { data: Point[]; tone?: string; unit?: string; height?: number; className?: string }) {
  // every chart needs its own gradient id, or all charts on the page paint with the first one's colour
  const data = useSame(raw);
  const fillId = `trend-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!data.some((d) => d.n > 0)) return <NoData height={height} className={className} />;
  return (
    <div className={cn("w-full", tone, className)} style={{ height }} role="img" aria-label={describe(data, unit)}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.4} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} interval="preserveStartEnd" minTickGap={28} height={20} />
          <Tooltip cursor={{ stroke: "currentColor", strokeOpacity: 0.3 }} content={<Tip unit={unit} />} />
          <Area type="monotone" dataKey="n" stroke="currentColor" strokeWidth={2} fill={`url(#${fillId})`} dot={false} activeDot={{ r: 4 }} {...anim()} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function DonutTip({ active, payload, format }: { active?: boolean; payload?: { name?: string | number; value?: number | string }[]; format: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md">
      <span className="block text-muted-foreground">{String(payload[0].name)}</span>
      <b className="tabular-nums">{format(Number(payload[0].value))}</b>
    </div>
  );
}

/** A ring split into parts. Each part brings its own fill class (like "fill-primary") so it matches the rest of the page. */
export function DonutChart({ parts: raw, label, format = (n) => n.toLocaleString("en-IN"), className }: { parts: { name: string; value: number; fill: string }[]; label: string; format?: (n: number) => string; className?: string }) {
  const parts = useSame(raw);
  if (!parts.some((p) => p.value > 0)) return <div className={cn("grid size-44 shrink-0 place-items-center rounded-full border-[10px] border-surface-2 text-center text-xs text-muted-foreground", className)} role="img" aria-label="No data found">No data</div>;
  return (
    <div className={cn("size-44 shrink-0", className)} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={parts} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="none" {...anim()}>
            {parts.map((p) => <Cell key={p.name} className={p.fill} />)}
          </Pie>
          <Tooltip content={<DonutTip format={format} />} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

const cut = (t: string) => (t.length > 17 ? t.slice(0, 16) + "…" : t);

/**
 * Horizontal bars with a name on the left and a value on the right: rankings, steps of a funnel, kinds of things made.
 * `fills` can give each bar its own class (like "fill-primary"); `note` can swap the number at the end for text.
 */
export function BarList({ rows: raw, tone = "text-primary", unit, fills, note, className }: {
  rows: { name: string; value: number }[]; tone?: string; unit?: string; fills?: string[]; note?: (row: { name: string; value: number }, i: number) => string; className?: string;
}) {
  const rows = useSame(raw);
  const [hot, setHot] = useState<number | null>(null);
  // on a phone the name column and the value text are made narrower so the bars still get room
  const box = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setNarrow(el.clientWidth < 360);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const label = rows.map((r) => `${r.name}: ${r.value}`).join(", ");
  if (!rows.some((r) => r.value > 0)) return <NoData className={className} text="Nothing to rank in this period." />;
  return (
    <div ref={box} className={cn("w-full", tone, className)} style={{ height: rows.length * (narrow ? 32 : 36) + 6 }} role="img" aria-label={label || "No data"}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: note ? (narrow ? 70 : 96) : (narrow ? 30 : 40), left: 0, bottom: 0 }} barCategoryGap="26%">
          <XAxis type="number" hide domain={[0, "dataMax"]} />
          <YAxis type="category" dataKey="name" width={narrow ? 82 : 112} tickLine={false} axisLine={false} tick={{ fontSize: narrow ? 11 : 12, fill: "var(--foreground)" }} tickFormatter={(t: string) => (narrow && t.length > 12 ? t.slice(0, 11) + "…" : cut(t))} interval={0} />
          <Tooltip cursor={false} content={<Tip unit={unit} />} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} {...anim()} minPointSize={2} onMouseEnter={(_, i) => setHot(i)} onMouseLeave={() => setHot(null)}>
            {rows.map((r, i) => <Cell key={r.name} className={fills?.[i]} fill={fills ? undefined : "currentColor"} fillOpacity={hot === null || hot === i ? 1 : 0.4} stroke="none" style={{ transition: "fill-opacity 120ms" }} />)}
            <LabelList dataKey="value" position="right" style={{ fontSize: 12, fontWeight: 600, fill: "var(--foreground)" }} formatter={(v: unknown) => String(v)} content={note ? (props) => {
              const { x = 0, y = 0, width = 0, height = 0, index = 0 } = props as { x?: number; y?: number; width?: number; height?: number; index?: number };
              return <text x={Number(x) + Number(width) + 8} y={Number(y) + Number(height) / 2} dominantBaseline="central" style={{ fontSize: 12, fontWeight: 600, fill: "var(--foreground)" }}>{note(rows[index], index)}</text>;
            } : undefined} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
