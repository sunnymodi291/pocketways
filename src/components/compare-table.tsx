"use client";

import { Heart, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MONTHS, fmt, hrsLabel } from "@/lib/engine";
import { iconByName } from "@/lib/icons";
import type { SavedTrip } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { CompareRow } from "./compare-mobile";
import { DestIcon, Tag } from "./kit";

const cell = "border-b border-line px-3.5 py-3 text-left align-top text-[13.5px] font-normal";
const labelCell = cn(cell, "sticky left-0 z-[1] bg-surface text-[13px] text-muted-foreground");
const sub = "mt-0.5 block text-xs text-muted-foreground";

/** Wider screens: one column per trip, with its name, price and buttons pinned on top while the details scroll. */
export function CompareTable({ rows, month, savedIds, onSave, onOpen }: {
  rows: CompareRow[];
  month: number;
  savedIds: string[];
  onSave: (id: string) => void;
  onOpen: (t: SavedTrip) => void;
}) {
  const lowest = (values: number[]) => (new Set(values).size > 1 ? Math.min(...values) : null);
  const cheapest = lowest(rows.map((x) => x.r.cost.total));
  const fastest = lowest(rows.map((x) => x.r.mode?.hrs ?? 0));
  const topRated = Math.max(...rows.map((x) => x.d.rating));

  const Group = ({ title }: { title: string }) => (
    <tr>
      <th scope="colgroup" colSpan={rows.length + 1} className="px-3.5 pt-5 pb-1.5 text-left text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        <span className="sticky left-3.5">{title}</span>
      </th>
    </tr>
  );
  const Row = ({ label, f }: { label: React.ReactNode; f: (x: CompareRow) => React.ReactNode }) => (
    <tr className="group/row">
      <th scope="row" className={labelCell}>{label}</th>
      {rows.map((x) => <td key={x.it.id} className={cn(cell, "group-hover/row:bg-surface-2/50")}>{f(x)}</td>)}
    </tr>
  );
  const money = (k: "stay" | "food" | "local" | "act", note?: (x: CompareRow) => string) => {
    const low = lowest(rows.map((x) => x.r.cost[k]));
    const Value = (x: CompareRow) => (
      <>
        <span className={cn("tabular-nums", x.r.cost[k] === low && "font-semibold text-good")}>{fmt(x.r.cost[k])}</span>
        {note && <span className="ml-1.5 text-xs text-muted-foreground">{note(x)}</span>}
      </>
    );
    return Value;
  };

  return (
    <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: 150 + rows.length * 170 }}>
      <thead>
        <tr>
          <th className={cn(cell, "sticky top-0 left-0 z-[3] w-[150px] bg-surface")}><span className="sr-only">Detail</span></th>
          {rows.map((x) => {
            const on = savedIds.includes(x.it.id);
            const people = x.it.travelers || 2;
            return (
              <th key={x.it.id} scope="col" className={cn(cell, "sticky top-0 z-[2] bg-surface")}>
                <div className="grid gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2"><DestIcon d={x.d} className="size-5" /></span>
                    <div className="min-w-0">
                      <b className="block truncate text-[15.5px]" title={x.d.name}>{x.d.name}</b>
                      <small className="block truncate text-xs text-muted-foreground">From {x.o.name} · {x.it.days} days</small>
                    </div>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2">
                      <b className={cn("text-[24px] leading-tight tabular-nums", x.r.cost.total === cheapest ? "text-good" : "text-foreground")}>{fmt(x.r.cost.total)}</b>
                      {x.r.cost.total === cheapest && <Tag tone="good">Cheapest</Tag>}
                    </div>
                    <small className={sub}>per person · {fmt(x.r.cost.total * people)} for {people}</small>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" className="flex-1 rounded-lg" onClick={() => onOpen(x.it)}>Open trip</Button>
                    <Button size="icon-sm" variant="outline" className="rounded-lg" aria-pressed={on} aria-label={`${on ? "Unsave" : "Save"} ${x.d.name}`} title={on ? "Saved" : "Save"} onClick={() => onSave(x.it.id)}><Heart className={cn(on && "fill-current text-primary")} /></Button>
                  </div>
                </div>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        <Group title="Getting there" />
        <Row label="Time, one way" f={(x) => {
          const best = (x.r.mode?.hrs ?? 0) === fastest;
          return <span className="flex flex-wrap items-center gap-x-2"><b className={cn("text-[15px]", best && "text-good")}>{x.r.mode ? hrsLabel(x.r.mode.hrs) : "Nearby"}</b>{best && <Tag tone="good">Fastest</Tag>}</span>;
        }} />
        <Row label="How, return fare" f={(x) => {
          if (!x.r.mode) return "Local travel";
          const I = iconByName(x.r.mode.icon);
          return <><span className="flex items-center gap-1.5"><I className="size-[15px] shrink-0" />{x.r.mode.name}</span><small className={sub}>{fmt(x.r.cost.travel)} return</small></>;
        }} />

        <Group title="Costs per person" />
        <Row label="Stay" f={money("stay", (x) => `${x.r.cost.nights} night${x.r.cost.nights > 1 ? "s" : ""}`)} />
        <Row label="Food" f={money("food")} />
        <Row label="Local transport" f={money("local")} />
        <Row label="Activities" f={money("act")} />

        <Group title="When to go" />
        <Row label={`Weather in ${MONTHS[month - 1]}`} f={(x) => {
          const I = iconByName(x.r.wx.icon);
          return (
            <>
              <span className="flex items-center gap-1.5"><I className="size-[15px] shrink-0" />{x.r.wx.label}</span>
              <small className={cn(sub, x.r.season === "peak" && "text-good", x.r.season === "off" && "text-warn")}>{x.r.season === "peak" ? "Best season" : x.r.season === "off" ? "Off-season" : "Regular season"}</small>
            </>
          );
        }} />
        <Row label={<>Best months<small className={sub}>Green good, red avoid · outline is {MONTHS[month - 1]}</small></>} f={(x) => (
          <div className="grid max-w-[220px] grid-cols-6 gap-1">
            {MONTHS.map((m, i) => {
              const good = x.d.best.includes(i + 1);
              const bad = x.d.avoid.includes(i + 1);
              return (
                <span key={m} title={`${m}: ${good ? "good" : bad ? "avoid" : "okay"}`}
                  className={cn("grid h-6 place-items-center rounded-md text-[10.5px] font-medium", good ? "bg-good/20 text-good" : bad ? "bg-bad/20 text-bad" : "bg-surface-2 text-muted-foreground", i + 1 === month && "font-bold ring-1 ring-foreground ring-inset")}>
                  {m.slice(0, 3)}
                </span>
              );
            })}
          </div>
        )} />

        <Group title="Good to know" />
        <Row label="Rating" f={(x) => <span className="flex flex-wrap items-center gap-x-2"><span className={cn("flex items-center gap-1", x.d.rating === topRated && "font-semibold text-good")}><Star className="size-[15px] fill-current text-warn" />{x.d.rating}</span>{x.d.rating === topRated && <Tag tone="good">Top rated</Tag>}</span>} />
        {rows.some((x) => x.d.visa) && <Row label="Visa" f={(x) => x.d.visa ?? "Not needed"} />}
      </tbody>
    </table>
  );
}
