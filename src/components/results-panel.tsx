"use client";

import { copyText, useCopied } from "@/lib/use-copied";
import {
  ArrowLeft, ArrowLeftRight, BookOpen, Ban, Check, Copy, Dices, ExternalLink, Heart, Image as ImageIcon, Info,
  Minus, Plane, Plus, Star, TriangleAlert,
  Share2,
  ChevronRight,
  Lightbulb,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  MONTHS, budgetPP, fareKey, fmt, hrsLabel, itinerary, originOf, type DayPlan, type Result,
} from "@/lib/engine";
import { Lbl, iconByName } from "@/lib/icons";
import { extrasLinks, liveLinks, planText, stayLinks, waUrl } from "@/lib/links";
import { useResults, useTrip, useTripFor } from "@/lib/store";
import { cn } from "@/lib/utils";
import { DishCards } from "./itinerary-view";
import { EditableItinerary } from "./editable-itinerary";
import { editKey, useEdits } from "@/lib/edits";
import { TripExport } from "./trip-export";
import { logClick, trackStep } from "@/lib/track";
import { DestPhoto } from "./dest-photo";
import { FareAlert } from "./fare-alert";
import { FareHistory } from "./fare-history";
import { WeatherForecast } from "./weather-forecast";
import { DestIcon, Num, Seg, Stepper, Tag } from "./kit";
import { WhatsAppIcon } from "./brand-icons";
import { PackingList } from "./packing-list";
import { TravelNotes } from "./travel-notes";

function HeartBtn({ id, className, label }: { id: string; className?: string; label?: boolean }) {
  const on = useTrip((s) => s.saved.some((x) => x.id === id));
  const toggle = useTrip((s) => s.toggleSave);
  return (
    <button
      type="button"
      aria-pressed={on}
      title={on ? "Remove from My trips" : "Save to My trips"}
      aria-label={on ? "Remove from My trips" : "Save to My trips"}
      onClick={(e) => { e.stopPropagation(); toggle(id); }}
      className={cn("grid place-items-center rounded-lg border border-line transition-colors duration-200 hover:border-primary hover:text-primary", on && "border-primary bg-primary text-primary-foreground hover:text-primary-foreground", label ? "h-8 gap-2 px-3 text-[13px] font-medium" : "size-8", className)}
    >
      <span className="flex items-center gap-2"><Heart className={cn("size-4", on && "fill-current")} />{label && (on ? "Saved" : "Save")}</span>
    </button>
  );
}
function CompareBtn({ id, label, className }: { id: string; label?: boolean; className?: string }) {
  const on = useTrip((s) => s.compare.some((c) => c.id === id));
  const toggle = useTrip((s) => s.toggleCompare);
  return (
    <button
      type="button"
      aria-pressed={on}
      title={on ? "Remove from compare" : "Add to compare"}
      aria-label={on ? "Remove from compare" : "Add to compare"}
      onClick={(e) => { e.stopPropagation(); toggle(id); }}
      className={cn("grid place-items-center rounded-lg border border-line transition-colors duration-200 hover:border-primary hover:text-primary", on && "border-primary bg-primary/15 text-primary", label ? "h-8 px-3 text-[13px] font-medium" : "size-8", className)}
    >
      <span className="flex items-center gap-2">{on ? <Check className="size-4" /> : <ArrowLeftRight className="size-4" />}{label && (on ? "Added" : "Compare")}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ list */
export function ResultsList({ onSurprise }: { onSurprise: () => void }) {
  const S = useTrip((s) => s.S);
  const set = useTrip((s) => s.set);
  const select = useTrip((s) => s.select);
  const selectedId = useTrip((s) => s.selectedId);
  const { results, stats } = useResults();
  const homeName = originOf(S.from)?.name ?? "your city"; // the city can be missing while the catalog loads or after it was removed
  const raise = isFinite(stats.cheapestHidden) ? Math.ceil(stats.cheapestHidden / 1000) * 1000 : 0;

  const shareList = () => {
    const lines = results.slice(0, 5).map((r, i) => `${i + 1}. ${r.d.name}: ${fmt(r.cost.total)}/person`);
    const text = ["✈ Top trips from " + homeName + " (" + fmt(budgetPP(S)) + "/person, " + S.days + " days):", ...lines, "", "See them ⬇", location.href].join("\n");
    window.open(waUrl(text), "_blank", "noopener");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-line px-5">
        <h2 className="text-base font-semibold">
          {results.length ? <><Num value={results.length} ms={500} /> trips for you</> : "No trips yet"}
        </h2>
        <div className="flex gap-1.5">
          <Button variant="outline" size="sm" onClick={onSurprise} title="Pick a random great trip"><Dices /> Surprise me</Button>
          <Button variant="outline" size="icon-sm" className="text-whatsapp hover:border-whatsapp hover:bg-whatsapp/10 hover:text-whatsapp" onClick={shareList} title="Share these trips on WhatsApp" aria-label="Share these trips on WhatsApp"><WhatsAppIcon /></Button>
        </div>
      </div>
      <div className="space-y-3 px-5 pt-3 pb-3">
        <p className="text-[13px] text-muted-foreground">From {homeName} · {fmt(budgetPP(S))}/person · {S.days} day{S.days > 1 ? "s" : ""} · {MONTHS[S.month - 1]}</p>
        <Seg
          size="sm"
          fill
          value={S.sort}
          onChange={(v) => set({ sort: v })}
          options={[{ v: "match", label: "Best match" }, { v: "cheap", label: "Cheapest" }, { v: "near", label: "Closest" }, { v: "rating", label: "Top rated" }]}
        />
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 pb-5">
        {!results.length && (
          <div className="rounded-xl border border-dashed border-line p-6 text-center text-[13px] text-muted-foreground">
            <b className="mb-1 block text-base text-foreground">Nothing fits all your filters</b>
            {raise ? (
              <>
                {stats.budget} trip{stats.budget > 1 ? "s" : ""} need a bigger budget. Cheapest starts at <b className="text-foreground">{fmt(stats.cheapestHidden)}</b>/person.
                <div className="mt-4"><Button onClick={() => set({ budget: raise, budgetMode: "pp" })}>Set budget to {fmt(raise)}</Button></div>
              </>
            ) : (
              "Try removing a vibe, allowing longer journeys, or switching off “Hide off-season”."
            )}
          </div>
        )}
        {results.map((r, i) => {
          const over = r.cost.total - budgetPP(S);
          const ModeIcon = iconByName(r.mode!.icon);
          const WxIcon = iconByName(r.wx.icon);
          return (
            <div
              key={r.d.id}
              role="button"
              tabIndex={0}
              data-active={r.d.id === selectedId}
              onClick={() => select(r.d.id)}
              onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); select(r.d.id); } }}
              style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }}
              className="tw-bar tw-rise relative flex cursor-pointer gap-3 rounded-xl border border-line bg-surface p-3 transition-colors duration-200 hover:border-primary/60"
            >
              <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-2"><DestIcon d={r.d} className="size-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="tw-underline truncate text-base font-semibold">{r.d.name}</span>
                  <span className="text-base font-semibold tabular-nums">{fmt(r.cost.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground"><span>{r.d.state}</span><span>per person</span></div>
                <div className="mt-2 flex flex-wrap gap-1.5 pr-[76px]">
                  <Tag tone="match">{r.score}% match</Tag>
                  <Tag><ModeIcon /> {hrsLabel(r.mode!.hrs)}</Tag>
                  <Tag><WxIcon /> {r.wx.label}</Tag>
                  {r.season === "peak" && <Tag tone="good">Best season</Tag>}
                  {r.season === "off" && <Tag tone="bad">Off-season</Tag>}
                  {r.within ? <Tag tone="good">Within budget</Tag> : <Tag tone="warn">{fmt(over)} over</Tag>}
                </div>
              </div>
              <div className="absolute right-3 bottom-3 flex gap-1.5">
                <CompareBtn id={r.d.id} />
                <HeartBtn id={r.d.id} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- detail */
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mt-6">
    <h3 className="mb-2.5 text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

const ExtLink = ({ href, children, sub }: { href: string; children: React.ReactNode; sub: string }) => (
  <a href={href} target="_blank" rel="noopener" className="tw-bar flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-primary/60">
    <div className="min-w-0"><div className="text-sm font-semibold">{children}</div><div className="truncate text-xs text-muted-foreground">{sub}</div></div>
    <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
  </a>
);

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "plan", label: "Plan" },
  { id: "travel", label: "Travel" },
  { id: "stay", label: "Stay & eat" },
  { id: "share", label: "Share" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function TripDetail({ onShareCard }: { onShareCard: (id: string) => void }) {
  const [planCopied, flashPlan] = useCopied();
  const id = useTrip((s) => s.selectedId)!;
  const S = useTrip((s) => s.S);
  const set = useTrip((s) => s.set);
  const select = useTrip((s) => s.select);
  const setMode = useTrip((s) => s.setMode);
  const fetchFare = useTrip((s) => s.fetchFare);
  const fares = useTrip((s) => s.fares);
  const fareDisabled = useTrip((s) => s.fareDisabled);
  const r = useTripFor(id);
  useEffect(() => { fetchFare(id); }, [id, S.from, S.month, fetchFare]);
  // for the source funnel in the admin's Analytics: someone opened a trip, and saw a live fare for it
  const shown = !!r;
  const sawFare = !!r?.opts.find((o) => o.live && !o.live.mock)?.live?.link;
  useEffect(() => { if (shown) trackStep("trip"); }, [shown]);
  useEffect(() => { if (sawFare) trackStep("fare"); }, [sawFare]);
  const edits = useEdits((s) => s.plans);
  useEffect(() => { useEdits.getState().hydrate(); }, []);
  const days = useMemo(() => (r ? itinerary(S, r) : []), [S, r]);
  // the plan shown everywhere (itinerary, PDF, calendar, share text): the traveller's edits for these exact
  // settings, otherwise the suggested plan. It follows the left panel on its own.
  const edited = edits[editKey(id, S.from, S.days, S.stay)];
  const plan = useMemo(() => (edited?.length === days.length ? edited : days), [edited, days]);
  const [tab, setTab] = useState<TabId>("overview");
  const tabsRef = useRef<HTMLDivElement>(null);
  const tabEls = useRef<(HTMLButtonElement | null)[]>([]);
  const dir = useRef(1); // which way the content slides in: 1 from the right, -1 from the left
  const [ind, setInd] = useState<{ left: number; width: number } | null>(null);
  const [slide, setSlide] = useState(false); // the underline only glides after its first placement
  const measure = () => {
    const el = tabEls.current[TABS.findIndex((x) => x.id === tab)];
    if (el) setInd({ left: el.offsetLeft, width: el.offsetWidth });
  };
  useEffect(() => setTab("overview"), [id]); // a different trip starts at its overview
  // keep the underline under the active tab, also when the panel is resized
  useEffect(() => {
    measure();
    const t = requestAnimationFrame(() => setSlide(true));
    const ro = new ResizeObserver(measure);
    if (tabsRef.current) ro.observe(tabsRef.current);
    return () => { cancelAnimationFrame(t); ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const pick = (t: TabId) => {
    dir.current = TABS.findIndex((x) => x.id === t) >= TABS.findIndex((x) => x.id === tab) ? 1 : -1;
    setTab(t);
    // when the tab bar is stuck to the top, bring the new tab's content into view
    requestAnimationFrame(() => { const el = tabsRef.current; if (el && el.getBoundingClientRect().top <= 60) el.nextElementSibling?.scrollIntoView({ block: "start" }); });
  };
  if (!r) return null;
  const d = r.d;
  const c = r.cost;
  const over = c.total - budgetPP(S);
  const WxIcon = iconByName(r.wx.icon);
  const k = (() => { const a = S.from, b = d.id; return `${a}-${b}`; })();
  void k;
  const live = r.opts.find((o) => o.live)?.live;
  const loading = Object.values(fares).some((f) => f.status === "loading");
  const parts: [string, number, string][] = [
    ["Travel", c.travel, "#2f5d8a"],
    ["Stay", c.stay, "#f3652f"],
    ["Food", c.food, "#5b8c3a"],
    ["Local transport", c.local, "#a35d3a"],
    ["Activities", c.act, "#d99a1e"],
    [d.intl && !d.visaEasy ? "Visa + misc" : "Buffer (5%)", c.misc, "#9a9288"],
  ];
  const agoLabel = (iso?: unknown) => {
    const h = Math.max(0, (Date.now() - new Date(String(iso)).getTime()) / 36e5);
    return h < 1 ? "just now" : h < 24 ? `${Math.round(h)}h ago` : `${Math.round(h / 24)}d ago`;
  };
  const text = () => planText(S, r, location.href, plan);

  return (
    <div className="h-full min-h-0 overflow-y-auto overscroll-contain">
      {/* slim bar stays put while the whole panel scrolls, so the content gets the full height */}
      <div className="sticky top-0 z-10 flex h-12 items-center justify-between gap-3 border-b border-line bg-surface/95 px-5 backdrop-blur">
        <button type="button" onClick={() => select(null)} className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-primary">
          <ArrowLeft className="size-4" /> All trips
        </button>
        {/* quick actions, so they are one tap away on every tab */}
        <div className="flex items-center gap-1.5">
          <CompareBtn id={d.id} label />
          <button
            type="button"
            onClick={() => window.open(waUrl(text()), "_blank", "noopener")}
            title="Share this trip on WhatsApp"
            aria-label="Share this trip on WhatsApp"
            className="grid size-8 place-items-center rounded-lg border border-line text-whatsapp transition-colors hover:border-whatsapp hover:bg-whatsapp/10"
          >
            <WhatsAppIcon />
          </button>
          <HeartBtn id={d.id} label />
        </div>
      </div>
      <div className="border-b border-line px-5 pt-4 pb-4">
        <DestPhoto d={d} className="mb-3 h-36 rounded-xl" />
        <div className="flex items-center gap-3">
          <DestIcon d={d} className="size-8 shrink-0" />
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold tracking-tight">{d.name}</h2>
            <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
              {d.state} · <Star className="size-3.5 fill-current text-warn" /> {d.rating} · <WxIcon className="size-3.5" /> {r.wx.label} in {MONTHS[S.month - 1]} · {r.score}% match
            </p>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{d.desc}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-primary bg-primary p-3 text-primary-foreground"><div className="text-[11px] text-primary-foreground/85">Per person</div><div className="text-lg font-bold tabular-nums"><Num value={c.total} format={fmt} /></div></div>
          <div className="rounded-xl border border-line bg-surface p-3"><div className="text-[11px] text-muted-foreground">Group of {S.travelers}</div><div className="text-lg font-bold tabular-nums"><Num value={c.total * S.travelers} format={fmt} /></div></div>
          <div className="rounded-xl border border-line bg-surface p-3"><div className="text-[11px] text-muted-foreground">{over <= 0 ? "You save" : "Over budget"}</div><div className={cn("text-lg font-bold tabular-nums", over <= 0 ? "text-good" : "text-warn")}><Num value={Math.abs(over)} format={fmt} /></div></div>
        </div>
      </div>

      <div ref={tabsRef} role="tablist" aria-label="Trip sections" className="sticky top-12 z-10 flex border-b border-line bg-surface/95 px-3 backdrop-blur">
        {TABS.map((t, i) => {
          const on = tab === t.id;
          return (
            <button key={t.id} ref={(el) => { tabEls.current[i] = el; }} type="button" role="tab" id={`tab-${t.id}`} aria-selected={on} aria-controls={`panel-${t.id}`} onClick={() => pick(t.id)}
              className={cn("relative flex-1 px-1 py-3 text-[13px] font-medium whitespace-nowrap transition-[color,transform] duration-200 active:scale-95", on ? "text-primary" : "text-muted-foreground hover:text-foreground")}>
              <span className={cn("inline-block transition-transform duration-300 ease-[var(--ease)]", on && "-translate-y-px scale-105")}>{t.label}</span>
            </button>
          );
        })}
        {/* one underline that glides to the active tab and stretches to its width */}
        {ind && (
          <span aria-hidden="true" className={cn("pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-primary", slide && "transition-[transform,width] duration-300 ease-[var(--ease)]")}
            style={{ width: Math.max(0, ind.width - 16), transform: `translateX(${ind.left + 8}px)` }} />
        )}
      </div>
      {/* the content slides in sideways: clip that so the panel never shows a horizontal scrollbar */}
      <div className="scroll-mt-[104px] overflow-x-clip">
      <div key={tab} role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tw-slide scroll-mt-[104px] px-5 pt-1 pb-8" style={{ "--dx": `${dir.current * 18}px` } as React.CSSProperties}>
        {tab === "overview" && (
          <>
            {r.flags.map((f, i) => (
              <div key={i} className={cn("mt-3 flex items-start gap-2 rounded-xl border p-3 text-[13px]", f.t === "warn" ? "border-warn/40 text-warn" : "border-blue/40 text-blue")}>
                {f.t === "warn" ? <TriangleAlert className="mt-0.5 size-4 shrink-0" /> : <Info className="mt-0.5 size-4 shrink-0" />}
                <span><Lbl text={f.m} /></span>
              </div>
            ))}

            <Section title="Where your money goes">
              <div className="flex h-3 overflow-hidden rounded-full bg-surface-2">
                {parts.map(([n, v, col]) => <div key={n} style={{ flex: Math.max(v, 1), background: col }} />)}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
                {parts.map(([n, v, col]) => (
                  <div key={n} className="flex items-center gap-2"><i className="size-2.5 rounded-full" style={{ background: col }} />{n}<b className="ml-auto tabular-nums">{fmt(v)}</b></div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {c.nights} night{c.nights > 1 ? "s" : ""} · {S.stay === "hostel" ? "hostel beds" : S.stay === "luxury" ? "luxury stays" : S.stay === "mid" ? "3★–4★ hotels" : "budget hotels"} · {r.season === "peak" ? "peak-season pricing" : r.season === "off" ? "off-season discount applied" : "regular pricing"}
              </p>
            </Section>

            <Section title="Weather forecast">
              <WeatherForecast lat={d.lat} lng={d.lng} name={d.name} days={7} />
            </Section>

            <Section title="Good to know">
              <ul className="space-y-1.5 text-[13px] text-muted-foreground">
                {d.tips.map((t) => <li key={t} className="flex gap-2"><Lightbulb className="mt-0.5 size-3.5 shrink-0 text-good" />{t}</li>)}
                {d.skip.map((t) => <li key={t} className="flex gap-2"><Ban className="mt-0.5 size-3.5 shrink-0 text-bad" />{t}</li>)}
              </ul>
            </Section>
            <p className="mt-6 text-xs text-muted-foreground">Costs are estimates based on typical {new Date().getFullYear()} prices and distances. Always confirm before booking.</p>
          </>
        )}

        {tab === "plan" && (
          <>
          <Section title={`Your ${S.days}-day plan`}>
            <EditableItinerary base={days} storeKey={editKey(d.id, S.from, S.days, S.stay)} stickyTop={96} />
            <TripExport days={plan} destName={d.name} month={S.month} share={{ destId: d.id, from: S.from, travelers: S.travelers, stay: S.stay }} doc={{
              title: `${d.name} trip plan`,
              subtitle: `${originOf(S.from)?.name ?? "Home"} to ${d.name} · ${S.days} days · ${MONTHS[S.month - 1]} · ${S.travelers} ${S.travelers === 1 ? "traveller" : "travellers"}`,
              facts: [
                ["Per person", fmt(c.total)],
                [`Group of ${S.travelers}`, fmt(c.total * S.travelers)],
                ["Getting there", r.mode ? `${r.mode.name}, ~${hrsLabel(r.mode.hrs)}` : "Local"],
                ["Weather", `${r.wx.label} in ${MONTHS[S.month - 1]}`],
              ],
              eat: d.eat, tips: d.tips, skip: d.skip, link: typeof location === "undefined" ? undefined : location.href,
            }} />
          </Section>
          {d.intl && <Section title="Visa and money"><TravelNotes d={d} /></Section>}
          <Section title="What to pack">
            <PackingList d={d} month={S.month} days={S.days} group={S.group} from={S.from} />
          </Section>
          </>
        )}

        {tab === "travel" && (
          <>
            <Section title="How to get there">
              <div className="space-y-2">
                {r.opts.length ? r.opts.map((o) => {
                  const I = iconByName(o.icon);
                  const on = r.mode?.mode === o.mode;
                  return (
                    <button key={o.mode} type="button" onClick={() => setMode(d.id, o.mode)} aria-pressed={on}
                      className={cn("tw-bar flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors", on ? "border-primary bg-primary/10" : "border-line bg-surface hover:border-primary/60")} data-active={on}>
                      <I className="size-5 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                          {o.name}
                          {o.live ? <Tag tone="good">{o.live.mock ? "DEMO" : "LIVE"}</Tag> : o.mode === "flight" && loading ? <Tag>checking live fare…</Tag> : o.mode === "flight" && !fareDisabled ? <Tag>estimate</Tag> : null}
                        </div>
                        <div className="text-xs text-muted-foreground">{hrsLabel(o.hrs)} one way · {o.note}{o.live ? ` · updated ${agoLabel(o.live.fetched_at)}` : ""}</div>
                      </div>
                      <div className="text-right text-sm font-bold tabular-nums">{fmt(o.cost)}<small className="block text-[10px] font-normal text-muted-foreground">return / person</small></div>
                    </button>
                  );
                }) : <p className="text-sm text-muted-foreground">Too close to need long-distance travel.</p>}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Pick one and the trip cost updates. Fares marked LIVE are the cheapest return per adult for that month.</p>
            </Section>

            <Section title="Prices and booking">
              {live?.link ? (
                <div className="mb-2.5">
                  <Button asChild className="w-full"><a href={String(live.link)} target="_blank" rel="noopener sponsored" onClick={() => logClick({ kind: "flight", dest: d.id, from: S.from, month: S.month, price: typeof live.price === "number" ? Math.round(live.price) : undefined, mock: !!live.mock })}><Plane /> Book this fare · {fmt(live.price)} return</a></Button>
                  <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Cheapest return found for {MONTHS[S.month - 1]}{live.fetched_at ? `, checked ${agoLabel(live.fetched_at)}` : ""}. Opens the booking site.</p>
                </div>
              ) : (
                <p className="mb-2.5 rounded-xl border border-dashed border-line p-3 text-[13px] text-muted-foreground">No live fare for this route right now, so the cost above is an estimate. Check the sites below for today&apos;s prices.</p>
              )}
              {typeof live?.price === "number" && !live.mock && fareKey(S, d) && <FareHistory fareKey={fareKey(S, d)!} price={live.price} />}
              {typeof live?.price === "number" && <FareAlert from={S.from} destId={d.id} month={S.month} price={live.price} />}
              <h4 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Compare on other sites</h4>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                {liveLinks(S, d).map(([l, h]) => (
                  <Button key={l} asChild variant="outline" size="sm" className="h-9 justify-start px-3 text-xs"><a href={h} target="_blank" rel="noopener"><Lbl text={l} className="size-4 shrink-0" /></a></Button>
                ))}
              </div>
            </Section>          </>
        )}

        {tab === "stay" && (
          <>
            <Section title="Where to stay">
              <div className="space-y-2">
                {stayLinks(S, d).map(([l, site, h]) => <ExtLink key={l + site} href={h} sub={`Live prices on ${site}`}><Lbl text={l} className="mr-2 inline size-4 text-primary" /></ExtLink>)}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Your plan budgets about {fmt(c.stay / c.nights)} per person per night for stay.</p>
            </Section>

            <Section title="Must eat">
              <DishCards d={d} />
            </Section>

            <Section title="Things to do & extras">
              <div className="space-y-2">
                {extrasLinks(d).map(([l, sub, h]) => <ExtLink key={l} href={h} sub={sub}><Lbl text={l} className="mr-2 inline size-4 text-primary" /></ExtLink>)}
              </div>
            </Section>
          </>
        )}

        {tab === "share" && (
          <>
            <Section title="Split with friends">
              <div className="rounded-xl border border-line bg-surface p-4">
                <div className="flex items-center justify-between text-sm"><span>How many people?</span><div className="w-32"><Stepper label="people" value={S.travelers} min={1} max={20} onChange={(v) => set({ travelers: v })} /></div></div>
                <div className="mt-3 flex justify-between border-t border-line pt-3 text-sm"><span>Each person pays</span><b className="tabular-nums">{fmt(c.total)}</b></div>
                <div className="mt-1 flex justify-between text-sm"><span>Total trip cost</span><b className="tabular-nums">{fmt(c.total * S.travelers)}</b></div>
              </div>
            </Section>

            <Section title="Send it">
              <div className="flex flex-wrap gap-2">
                <Button className="bg-whatsapp text-[#04321a] hover:bg-whatsapp/85" onClick={() => window.open(waUrl(text()), "_blank", "noopener")}><WhatsAppIcon /> Share on WhatsApp</Button>
                <Button variant="outline" onClick={async () => { if (await copyText(text())) flashPlan(); else toast("Couldn't copy. Select & copy manually"); }}>{planCopied ? <Check /> : <Copy />} {planCopied ? "Copied" : "Copy plan & link"}</Button>
                <Button variant="outline" onClick={() => onShareCard(d.id)}><ImageIcon /> Share card</Button>
              </div>
              <button type="button" onClick={() => pick("plan")} className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 text-left transition-colors hover:border-primary/60">
                <span className="min-w-0"><b className="block text-sm font-semibold">Link to your edited plan, calendar, reminder, PDF</b><span className="block text-xs text-muted-foreground">They live at the bottom of the Plan tab</span></span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </Section>

            <Section title="Go further">
              <div className="flex flex-wrap gap-2">
                <CompareBtn id={d.id} label className="h-9" />
                <Button asChild variant="outline"><Link href={`/guides/${d.id}`}><BookOpen /> Full {d.name} guide</Link></Button>
              </div>
            </Section>
          </>
        )}
      </div>
      </div>
    </div>
  );
}

export type { Result };
export { HeartBtn, CompareBtn, Minus, Plus };
