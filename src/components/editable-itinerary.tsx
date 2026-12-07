"use client";

import { ArrowDown, ArrowUp, Check, ChevronDown, Clock, Lightbulb, Lock, Moon, Pencil, Plus, RotateCcw, Sun, Sunrise, Sunset, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, type DayPlan, type Slot } from "@/lib/engine";
import { useEdits } from "@/lib/edits";
import { useGate } from "@/lib/use-gate";
import { cn } from "@/lib/utils";
import { Dropdown } from "./kit";
import { MealLine, NonVegIcon, VegIcon } from "./diet-mark";

type Diet = "all" | "veg" | "nonveg";
const TIMES = ["Morning", "Afternoon", "Evening", "Night"];
const dot = (k: Slot["kind"]) => (k === "meal" ? "bg-warn" : k === "travel" ? "bg-blue" : k === "stay" ? "bg-good" : "bg-primary");

/** The time of day as a small icon, so a day reads at a glance. */
const TIME_ICON: Record<string, typeof Sun> = { Morning: Sunrise, Afternoon: Sun, Evening: Sunset, Night: Moon };

const itemsOf = (slots: Slot[], icon?: string) => slots.filter((s) => s.kind !== "meal").map((s) => (s.kind === "travel" ? `@${icon ?? "car-front"} ${s.text}` : s.text));
const clone = (p: DayPlan[]): DayPlan[] => JSON.parse(JSON.stringify(p));

/** Itinerary the traveller can reshape: edit, delete, reorder (also across days) and add stops. Saved on this device. */
export function EditableItinerary({ base, storeKey, onChange, stickyTop }: { base: DayPlan[]; storeKey: string; onChange?: (plan: DayPlan[]) => void; /** when the page has its own sticky bars, the day jump row sticks just below them (pixels from the top) */ stickyTop?: number }) {
  const { plans, hydrate, save, reset } = useEdits();
  const { locked, gate } = useGate();
  const WHY = { title: "Sign in to edit your plan", description: "Reorder stops, change them or add your own, and they stay with the trip on every device." };
  /** Wraps an edit action: signed-in people run it, everyone else gets the sign-in popup. */
  const g = <A extends unknown[]>(fn: (...a: A) => void) => (...a: A) => gate(WHY, () => fn(...a));
  useEffect(hydrate, [hydrate]);
  const saved = plans[storeKey];
  // a saved plan only applies while its length still matches the trip
  const edited = !!saved && saved.length === base.length;
  const plan = useMemo(() => (edited ? saved : base), [edited, saved, base]);
  useEffect(() => { onChange?.(plan); }, [plan, onChange]);

  const [diet, setDiet] = useState<Diet>("all");
  const [editing, setEditing] = useState<{ d: number; i: number } | null>(null);
  const [draft, setDraft] = useState({ a: "", b: "" });
  const [adding, setAdding] = useState<number | null>(null);
  const [closed, setClosed] = useState<Set<number>>(new Set()); // days folded away to skim the plan
  const [current, setCurrent] = useState(1); // the day nearest the top while scrolling, for the jump row
  const cards = useRef<(HTMLElement | null)[]>([]);
  const [add, setAdd] = useState({ time: "Afternoon", text: "" });
  // a different trip, or new days/month from the left panel: drop any half-finished edit so it can't land on the wrong stop
  useEffect(() => { setEditing(null); setAdding(null); setClosed(new Set()); }, [storeKey]);
  // follow the scroll: the last day whose card has reached the sticky bars is the highlighted one
  useEffect(() => {
    const first = cards.current[0];
    if (!first || plan.length < 2) return;
    let scroller: HTMLElement | null = first.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    const target: HTMLElement | Window = scroller ?? window;
    let raf = 0;
    const update = () => {
      raf = 0;
      const line = (scroller ? scroller.getBoundingClientRect().top : 0) + (stickyTop ?? 0) + 70;
      let day = 1;
      cards.current.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= line) day = i + 1; });
      setCurrent(day);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => { target.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [plan.length, stickyTop]);
  const jump = (day: number) => {
    setClosed((c) => { const n = new Set(c); n.delete(day); return n; });
    requestAnimationFrame(() => cards.current[day - 1]?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const toggleDay = (day: number) => setClosed((c) => { const n = new Set(c); if (n.has(day)) n.delete(day); else n.add(day); return n; });

  const commit = (fn: (p: DayPlan[]) => void) => {
    const next = clone(plan);
    fn(next);
    next.forEach((d) => { d.items = itemsOf(d.slots); });
    save(storeKey, next);
  };
  const move = (d: number, i: number, dir: -1 | 1) =>
    commit((p) => {
      const [s] = p[d].slots.splice(i, 1);
      const to = i + dir;
      if (to >= 0 && to <= p[d].slots.length) p[d].slots.splice(to, 0, s);
      else if (dir < 0 && d > 0) p[d - 1].slots.push(s);
      else if (dir > 0 && d < p.length - 1) p[d + 1].slots.unshift(s);
      else p[d].slots.splice(i, 0, s);
    });
  const startEdit = (d: number, i: number) => {
    const s = plan[d].slots[i];
    setEditing({ d, i });
    setDraft(s.meal ? { a: s.meal.veg, b: s.meal.nonveg } : { a: s.text, b: "" });
  };
  const applyEdit = () => {
    if (!editing) return;
    const { d, i } = editing;
    commit((p) => {
      const s = p[d].slots[i];
      if (s.meal) s.meal = { veg: draft.a.trim() || s.meal.veg, nonveg: draft.b.trim() || s.meal.nonveg };
      else s.text = draft.a.trim() || s.text;
    });
    setEditing(null);
  };
  const applyAdd = (d: number) => {
    if (!add.text.trim()) return;
    commit((p) => p[d].slots.push({ time: add.time, kind: "sight", text: add.text.trim() }));
    setAdd({ time: "Afternoon", text: "" });
    setAdding(null);
  };

  const icon = "h-7 w-7 grid place-items-center rounded-md text-muted-foreground transition-colors hover:bg-surface-2 hover:text-primary focus-visible:text-primary";
  const input = "w-full rounded-lg border border-line bg-background px-2.5 py-1.5 text-[13px] outline-none focus:border-primary";

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="text-muted-foreground">Food:</span>
        {(["all", "veg", "nonveg"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={diet === k} onClick={() => setDiet(k)}
            className={cn("rounded-full border px-3 py-1 text-xs font-medium transition-colors", diet === k ? "border-primary bg-primary text-primary-foreground" : "border-line hover:border-primary/60")}>
            {k === "all" ? "Show both" : <span className="inline-flex items-center gap-1">{k === "veg" ? <VegIcon className={cn(diet === k && "text-current")} /> : <NonVegIcon className={cn(diet === k && "text-current")} />} {k === "veg" ? "Veg" : "Non-veg"}</span>}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2">
          {edited && <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary">Edited by you</span>}
          {edited && (
            <button type="button" onClick={() => reset(storeKey)} className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-primary">
              <RotateCcw className="size-3.5" /> Reset
            </button>
          )}
        </span>
      </div>
      {locked ? (
        <button type="button" onClick={() => gate(WHY, () => {})} className="group/lk mb-3 flex w-full items-center gap-2.5 rounded-xl border border-dashed border-primary/50 bg-primary/5 px-3 py-2.5 text-left transition-colors duration-200 hover:bg-primary/10">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"><Lock className="size-4" /></span>
          <span className="min-w-0 flex-1 text-xs text-muted-foreground"><b className="block text-[13px] text-foreground">Sign in to make it yours</b>Edit, reorder or delete any stop and add your own. Free, takes five seconds.</span>
        </button>
      ) : (
        <p className="mb-3 text-xs text-muted-foreground">Make it yours: edit, reorder or delete any stop and add your own. Changes are saved on this device and used when you share or export.</p>
      )}

      {plan.length > 1 && (
        <div className={cn("-mx-1 mb-3 flex items-center gap-1.5 overflow-x-auto bg-surface/95 px-1 py-2 backdrop-blur tw-noscroll", stickyTop !== undefined && "sticky z-[5]")} style={stickyTop !== undefined ? { top: stickyTop } : undefined} role="navigation" aria-label="Jump to a day">
          {plan.map((x) => (
            <button key={x.day} type="button" onClick={() => jump(x.day)} aria-current={current === x.day ? "true" : undefined}
              className={cn("h-8 shrink-0 rounded-full border px-3 text-xs font-semibold transition-colors", current === x.day ? "border-primary bg-primary text-primary-foreground" : "border-line text-muted-foreground hover:border-primary hover:text-foreground")}>Day {x.day}</button>
          ))}
          <button type="button" onClick={() => setClosed(closed.size ? new Set() : new Set(plan.map((x) => x.day)))} className="ml-auto h-8 shrink-0 px-2 text-xs font-medium text-muted-foreground hover:text-primary">{closed.size ? "Open all" : "Fold all"}</button>
        </div>
      )}

      <div className="space-y-3">
        {plan.map((x, d) => {
          const open = !closed.has(x.day);
          return (
          <section key={x.day} ref={(el) => { cards.current[d] = el; }} data-day={x.day} aria-label={`Day ${x.day}`} className="scroll-mt-40 rounded-xl border border-line bg-surface">
            <button type="button" aria-expanded={open} aria-controls={`day-body-${x.day}`} onClick={() => toggleDay(x.day)} className="flex w-full items-center gap-3 rounded-xl p-3.5 text-left transition-colors hover:bg-surface-2/40">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-sm font-bold text-primary">{x.day}</span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm font-semibold">{x.title}</b>
                <span className="block text-[11px] text-muted-foreground">{x.slots.length} stops · about {fmt(x.spend)} a person for food and activities</span>
              </span>
              <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", open && "rotate-180")} aria-hidden />
            </button>
            {open && (
            <div id={`day-body-${x.day}`} className="px-3.5 pb-3.5">
            <ol className="space-y-0.5 border-l-2 border-line pl-4 text-[13px]">
              {x.slots.map((s, i) => {
                const isEditing = editing?.d === d && editing.i === i;
                const TimeIcon = TIME_ICON[s.time] ?? Clock;
                return (
                  <li key={`${s.time}-${i}`} className="group relative rounded-lg py-1.5 pr-1 hover:bg-surface-2/50">
                    <i className={cn("absolute -left-[22px] top-3.5 size-2.5 rounded-full border-2 border-surface", dot(s.kind))} />
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                          <TimeIcon className="size-3.5 shrink-0" aria-hidden /><span>{s.time}</span>
                        </div>
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input autoFocus aria-label={s.meal ? "Veg option" : "Stop"} className={input} value={draft.a} onChange={(e) => setDraft({ ...draft, a: e.target.value })}
                              onKeyDown={(e) => { if (e.key === "Enter") applyEdit(); if (e.key === "Escape") setEditing(null); }} />
                            {s.meal && <input aria-label="Non-veg option" className={input} value={draft.b} onChange={(e) => setDraft({ ...draft, b: e.target.value })}
                              onKeyDown={(e) => { if (e.key === "Enter") applyEdit(); if (e.key === "Escape") setEditing(null); }} />}
                            <div className="flex gap-1.5">
                              <button type="button" onClick={applyEdit} className="flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground"><Check className="size-3.5" /> Save</button>
                              <button type="button" onClick={() => setEditing(null)} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium"><X className="size-3.5" /> Cancel</button>
                            </div>
                          </div>
                        ) : s.meal ? (
                          <div className="space-y-0.5">
                            {s.kind === "meal" && <span className="sr-only">Meal. </span>}
                            {diet !== "nonveg" && <MealLine veg>{s.meal.veg}</MealLine>}
                            {diet !== "veg" && <MealLine veg={false}>{s.meal.nonveg}</MealLine>}
                          </div>
                        ) : (
                          <div>{s.text}</div>
                        )}
                      </div>
                      {!isEditing && !locked && (
                        <div className="flex shrink-0 items-center opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                          <button type="button" className={icon} aria-label="Move up" onClick={g(() => move(d, i, -1))} disabled={d === 0 && i === 0}><ArrowUp className="size-3.5" /></button>
                          <button type="button" className={icon} aria-label="Move down" onClick={g(() => move(d, i, 1))} disabled={d === plan.length - 1 && i === x.slots.length - 1}><ArrowDown className="size-3.5" /></button>
                          <button type="button" className={icon} aria-label="Edit" onClick={g(() => startEdit(d, i))}><Pencil className="size-3.5" /></button>
                          <button type="button" className={cn(icon, "hover:text-bad")} aria-label="Delete" onClick={g(() => commit((p) => p[d].slots.splice(i, 1)))}><Trash2 className="size-3.5" /></button>
                        </div>
                      )}
                      {!isEditing && locked && (
                        <button type="button" className={cn(icon, "opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100")} aria-label="Sign in to edit this stop" title="Sign in to edit" onClick={() => gate(WHY, () => {})}><Lock className="size-3.5" /></button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
            {adding === d ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="w-32"><Dropdown label="Time of day" value={add.time} onChange={(v) => setAdd({ ...add, time: v })} options={TIMES.map((t) => ({ v: t, label: t }))} triggerClassName="h-9 bg-surface-2" /></div>
                <input autoFocus aria-label="New stop" placeholder="Where to, or what to do?" className={cn(input, "min-w-[160px] flex-1")} value={add.text}
                  onChange={(e) => setAdd({ ...add, text: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") applyAdd(d); if (e.key === "Escape") setAdding(null); }} />
                <button type="button" onClick={() => applyAdd(d)} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">Add</button>
                <button type="button" onClick={() => setAdding(null)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium">Cancel</button>
              </div>
            ) : (
              <button type="button" onClick={g(() => { setAdding(d); setEditing(null); })} className="mt-3 flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                {locked ? <Lock className="size-3.5" /> : <Plus className="size-3.5" />} Add a stop to Day {x.day}
              </button>
            )}
            {x.tip && <p className="mt-3 flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted-foreground"><Lightbulb aria-hidden className="mt-px size-3.5 shrink-0 text-warn" /><span>{x.tip}</span></p>}
            </div>
            )}
          </section>
          );
        })}
      </div>
    </>
  );
}