"use client";

import { Heart, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MONTHS, fmt, hrsLabel, type Result } from "@/lib/engine";
import { iconByName } from "@/lib/icons";
import type { SavedTrip } from "@/lib/store";
import type { Destination, Origin } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DestIcon, Tag } from "./kit";

export interface CompareRow { it: SavedTrip; d: Destination; o: Origin; r: Result }

const short = (d: Destination) => d.name.split(" & ")[0];

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface-2/50 p-3">
      <h3 className="mb-2.5 flex items-baseline justify-between gap-2 text-[13px] font-semibold">
        {title}
        {hint && <span className="text-[11.5px] font-normal text-muted-foreground">{hint}</span>}
      </h3>
      <div className="grid grid-cols-1 gap-3">{children}</div>
    </section>
  );
}

/** One trip's line inside a card: name on the left, its value on the right, a bar to show how they differ. */
function Line({ d, value, note, share, best }: { d: Destination; value: React.ReactNode; note?: React.ReactNode; share?: number; best?: string }) {
  return (
    <div>
      <div className="flex items-center gap-2">
        <DestIcon d={d} className="size-4 shrink-0" />
        <span className="min-w-0 truncate text-[13.5px]">{short(d)}</span>
        {best && <Tag tone="good">{best}</Tag>}
        <b className={cn("ml-auto shrink-0 text-[15px] tabular-nums", best && "text-good")}>{value}</b>
      </div>
      {share !== undefined && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
          <div className={cn("h-full rounded-full", best ? "bg-good" : "bg-primary/60")} style={{ width: `${Math.max(4, share * 100)}%` }} />
        </div>
      )}
      {note && <p className="mt-1 text-[12px] text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Phones compare one question at a time, so two, three or four trips all read the same way with no sideways scrolling. */
export function CompareMobile({ rows, month, savedIds, onSave, onOpen }: {
  rows: CompareRow[];
  month: number;
  savedIds: string[];
  onSave: (id: string) => void;
  onOpen: (t: SavedTrip) => void;
}) {
  const totals = rows.map((x) => x.r.cost.total);
  const hours = rows.map((x) => x.r.mode?.hrs ?? 0);
  const [cheapest, dearest, fastest, slowest] = [Math.min(...totals), Math.max(...totals), Math.min(...hours), Math.max(...hours)];
  const topRated = Math.max(...rows.map((x) => x.d.rating));
  const parts = [["Stay", "stay"], ["Food", "food"], ["Local travel", "local"], ["Activities", "act"]] as const;

  return (
    <div className="grid grid-cols-1 gap-3">
      <Section title="Total per person" hint="Shorter bar costs less">
        {rows.map((x) => (
          <Line key={x.it.id} d={x.d} value={fmt(x.r.cost.total)} share={x.r.cost.total / dearest}
            best={x.r.cost.total === cheapest ? "Cheapest" : undefined}
            note={`${fmt(x.r.cost.total * (x.it.travelers || 2))} for ${x.it.travelers || 2}`} />
        ))}
      </Section>

      <Section title="Getting there" hint="One way">
        {rows.map((x) => (
          <Line key={x.it.id} d={x.d} value={x.r.mode ? hrsLabel(x.r.mode.hrs) : "Nearby"} share={slowest ? (x.r.mode?.hrs ?? 0) / slowest : undefined}
            best={(x.r.mode?.hrs ?? 0) === fastest ? "Fastest" : undefined}
            note={x.r.mode && `${x.r.mode.name} · ${fmt(x.r.cost.travel)} return`} />
        ))}
      </Section>

      <Section title="Where the money goes" hint="Per person">
        <table className="w-full table-fixed text-[12px] tracking-tight tabular-nums">
          <thead>
            <tr className="text-muted-foreground">
              <th className="w-[68px]"><span className="sr-only">Cost</span></th>
              {rows.map((x) => <th key={x.it.id} scope="col" className="pb-1.5 pl-1 text-right align-bottom font-medium"><DestIcon d={x.d} className="mb-1 ml-auto size-4" /><span className="block truncate">{short(x.d)}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {parts.map(([label, k]) => {
              const low = Math.min(...rows.map((x) => x.r.cost[k]));
              return (
                <tr key={k} className="border-t border-line">
                  <th scope="row" className="py-1.5 text-left font-normal text-muted-foreground">{label}</th>
                  {rows.map((x) => <td key={x.it.id} className={cn("py-1.5 pl-1 text-right", x.r.cost[k] === low && "font-semibold text-good")}>{fmt(x.r.cost[k])}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>

      <Section title={`Weather in ${MONTHS[month - 1]}`}>
        {rows.map((x) => {
          const I = iconByName(x.r.wx.icon);
          return (
            <Line key={x.it.id} d={x.d}
              value={<span className="flex items-center gap-1 text-[13.5px] font-medium"><I className="size-4" />{x.r.wx.label}</span>}
              note={x.r.season === "peak" ? <span className="text-good">Best season to go</span> : x.r.season === "off" ? <span className="text-warn">Off-season</span> : "Regular season"} />
          );
        })}
      </Section>

      <Section title="Best months to go" hint="Green good · red avoid">
        <div className="grid gap-2">
          <p className="text-[12px] text-muted-foreground">The outline marks {MONTHS[month - 1]}, your travel month.</p>
          <div aria-hidden className="grid grid-cols-12 gap-0.5 text-center text-[10px] text-muted-foreground">
            {MONTHS.map((m, i) => <span key={m} className={cn(i + 1 === month && "font-bold text-foreground")}>{m[0]}</span>)}
          </div>
          {rows.map((x) => (
            <div key={x.it.id}>
              <p className="mb-1 text-[12px] text-muted-foreground">{short(x.d)}</p>
              <div className="grid grid-cols-12 gap-0.5">
                {MONTHS.map((m, i) => {
                  const kind = x.d.best.includes(i + 1) ? "good" : x.d.avoid.includes(i + 1) ? "avoid" : "okay";
                  return <i key={m} title={`${m}: ${kind}`} className={cn("h-3 rounded-sm", kind === "good" ? "bg-good" : kind === "avoid" ? "bg-bad" : "bg-line", i + 1 === month && "outline-2 outline-offset-1 outline-foreground")}><span className="sr-only">{`${m}: ${kind}`}</span></i>;
                })}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Rating">
        {rows.map((x) => (
          <Line key={x.it.id} d={x.d} best={x.d.rating === topRated ? "Top rated" : undefined}
            value={<span className="flex items-center gap-1"><Star className="size-3.5 fill-current text-warn" />{x.d.rating}</span>} />
        ))}
      </Section>

      {rows.some((x) => x.d.visa) && (
        <Section title="Visa">
          {rows.map((x) => <Line key={x.it.id} d={x.d} value={<span className="text-[13px] font-medium">{x.d.visa ?? "Not needed"}</span>} />)}
        </Section>
      )}

      <Section title="Pick your trip">
        {rows.map((x) => {
          const on = savedIds.includes(x.it.id);
          return (
            <div key={x.it.id} className="flex items-center gap-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-primary"><DestIcon d={x.d} className="size-4.5" /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-semibold">{short(x.d)}</p>
                <p className="truncate text-[12px] text-muted-foreground">From {x.o.name} · {x.it.days} days</p>
              </div>
              <Button size="icon-sm" variant="outline" className="rounded-lg" aria-pressed={on} aria-label={`${on ? "Unsave" : "Save"} ${x.d.name}`} onClick={() => onSave(x.it.id)}><Heart className={cn(on && "fill-current text-primary")} /></Button>
              <Button size="sm" className="rounded-lg" onClick={() => onOpen(x.it)}>Open</Button>
            </div>
          );
        })}
      </Section>
    </div>
  );
}
