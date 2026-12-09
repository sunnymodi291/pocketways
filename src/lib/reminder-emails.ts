import { layout, SITE, type Block } from "./email";
import { MONTHS, fmt, hrsLabel, type DayPlan, type Result } from "./engine";
import type { Destination, Origin } from "./types";

/** The writing of each reminder email. Pure functions: everything personal comes in as arguments. */
export interface Day { date: string; code: number; rain: number; min: number; max: number }
export interface Built { subject: string; html: string; text: string }

export const niceDate = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const shortDay = (s: string) => new Date(s + "T12:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric" });
export const firstName = (n: string | null | undefined) => (n ?? "").trim().split(/\s+/)[0] || undefined;

/** WMO weather code to a small emoji for the day cards. */
export function icon(code: number) {
  if (code === 0) return "☀️";
  if (code <= 2) return "⛅";
  if (code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "🌧️";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "❄️";
  if (code >= 95) return "⛈️";
  return "☁️";
}

export const isBad = (x: Day) => x.rain >= 60 || x.min <= 8 || x.max >= 36;
export const weatherBlock = (days: Day[]): Block => ({
  type: "weather",
  title: "Forecast for your dates",
  days: days.slice(0, 8).map((x) => ({ label: shortDay(x.date), icon: icon(x.code), hi: x.max, lo: x.min, rain: x.rain, flag: isBad(x) })),
});

interface Common { who?: string; d: Destination; o: Origin; unsub: string }
const greet = (who?: string) => (who ? `${who}, ` : "");

/** "Your trip starts tomorrow": facts, the forecast, Day 1 from the traveller's own plan, and a local tip. */
export function tripEmail(a: Common & { start: string; end: string; days: number; ev: Result; plan: DayPlan[]; edited: boolean; forecast: Day[] }): Built {
  const { who, d, o, ev } = a;
  const day1 = a.plan[0];
  const nights = Math.max(1, a.days - 1);
  const overnight = !!ev.mode && ev.mode.hrs > 10;
  const link = `${SITE}/#from=${o.id}&days=${a.days}&trip=${d.id}`;
  const blocks: Block[] = [
    { type: "summary", title: "Your trip", rows: [
      ["Trip", `${d.name}, ${a.days} days`],
      ["Dates", `${niceDate(a.start)} to ${niceDate(a.end)}`],
      ["From", o.name],
      ...(ev.mode ? [["Getting there", `${ev.mode.name}, about ${hrsLabel(ev.mode.hrs)}`] as [string, string]] : []),
      ["Stay", `${nights} night${nights > 1 ? "s" : ""}`],
      ["Budget guide", `About ${fmt(ev.cost.total)} per person for two (estimate)`],
    ] },
    ...(a.forecast.length ? [weatherBlock(a.forecast)] : []),
    { type: "timeline", title: `Day 1: ${day1.title}`, rows: day1.slots.filter((s) => s.kind !== "meal").slice(0, 5).map((s) => ({ label: s.time, text: s.text })) },
    ...(a.edited ? [{ type: "note", tone: "info", text: "This is the plan you edited, not the suggested one." } as Block] : []),
    ...(d.tips[0] ? [{ type: "note", tone: "good", text: `Local tip: ${d.tips[0]}` } as Block] : []),
  ];
  const f0 = a.forecast[0];
  const mail = layout({
    preheader: `${greet(who)}Day 1 is ${day1.title.toLowerCase()}.${f0 ? ` Expect ${f0.max}°C and ${f0.rain}% rain.` : ""}`,
    eyebrow: "Trip reminder",
    heading: `${d.name} starts tomorrow`,
    name: who,
    intro: [
      overnight ? `Your ${d.name} trip starts tomorrow, and the journey is overnight, so you will probably leave this evening.` : `Your ${d.name} trip starts tomorrow, ${niceDate(a.start)}. Here is everything in one place.`,
      "Check your tickets, ID and phone charger tonight.",
    ],
    blocks,
    cta: { label: "Open your plan", href: link },
    secondary: { label: "See the full guide", href: `${SITE}/guides/${d.id}` },
    unsubscribe: a.unsub,
  });
  return { subject: `${greet(who)}${d.name} starts tomorrow`, ...mail };
}

/** Forecast warning for the traveller's own dates, with packing nudges for what is coming. */
export function weatherEmail(a: Common & { start: string; end: string; days: number; forecast: Day[] }): Built {
  const { who, d } = a;
  const bad = a.forecast.filter(isBad);
  const nudges = [
    bad.some((x) => x.rain >= 60) && "Rain is likely on some days. Pack a rain jacket or umbrella and keep an indoor option for those days.",
    bad.some((x) => x.min <= 8) && "It gets cold. Pack warm layers, and a cap and gloves if you will be out early or late.",
    bad.some((x) => x.max >= 36) && "It will be very hot in the afternoons. Plan sightseeing early and late, and carry water and sunscreen.",
  ].filter(Boolean) as string[];
  const mail = layout({
    preheader: `${greet(who)}${bad.length} of your ${a.forecast.length} days in ${d.name} need a little planning.`,
    eyebrow: "Weather heads-up",
    heading: `Weather heads-up for ${d.name}`,
    name: who,
    intro: [`The forecast for your ${d.name} trip (${niceDate(a.start)} to ${niceDate(a.end)}) has ${bad.length === 1 ? "one day" : `${bad.length} days`} worth planning around. The highlighted days are the ones to watch.`],
    blocks: [weatherBlock(a.forecast), ...nudges.slice(0, 3).map((text) => ({ type: "note", tone: "warn", text }) as Block)],
    cta: { label: "Open your plan", href: `${SITE}/#from=${a.o.id}&days=${a.days}&trip=${d.id}` },
    unsubscribe: a.unsub,
  });
  return { subject: `${greet(who)}weather heads-up for ${d.name}`, ...mail };
}

/** A fare fell below the price the traveller set. */
export function fareEmail(a: Common & { month: number; year: number; price: number; threshold: number; stops: number; from: string; to: string; today: string; link?: string }): Built {
  const { who, d, o } = a;
  const m = MONTHS[a.month - 1];
  const mail = layout({
    preheader: `${greet(who)}${m} flights to ${d.name} now start at ${fmt(a.price)}, ${fmt(a.threshold - a.price)} under your alert.`,
    eyebrow: "Fare alert",
    heading: `Fare dropped: ${o.name} to ${d.name}`,
    name: who,
    intro: [`Return flights for ${m} just fell to ${fmt(a.price)} per person. That is ${fmt(a.threshold - a.price)} below the price you set.`],
    blocks: [
      { type: "summary", title: "The fare", rows: [
        ["Route", `${o.name} to ${d.name} (${a.from} to ${a.to})`],
        ["Month", `${m} ${a.year}`],
        ["Now from", `${fmt(a.price)} return, per person`],
        ["Your alert", `below ${fmt(a.threshold)}`],
        ["Stops", a.stops === 0 ? "Non-stop" : `${a.stops} stop${a.stops > 1 ? "s" : ""}`],
        ["Checked", niceDate(a.today)],
      ] },
      { type: "note", tone: "warn", text: "Fares change quickly and can sell out. Check the final price on the booking page before you pay." },
    ],
    cta: { label: "See the fare", href: a.link || `${SITE}/#from=${o.id}&trip=${d.id}` },
    secondary: { label: "Plan this trip on Pocketways", href: `${SITE}/#from=${o.id}&trip=${d.id}` },
    unsubscribe: a.unsub,
  });
  return { subject: `${greet(who)}fare dropped: ${o.name} to ${d.name}`, ...mail };
}
/** A place the traveller saved is clearly cheaper than usual. Sent only to people who turned price-drop tips on. */
export function fareTipsEmail(a: { who?: string; unsub: string; today: string; drops: { d: Destination; o: Origin; month: number; year: number; price: number; usual: number; saves: number; pct: number; stops: number; link?: string; key?: string }[] }): Built {
  const first = a.drops[0];
  const one = a.drops.length === 1;
  const mail = layout({
    preheader: `${greet(a.who)}${first.d.name} is ${fmt(first.saves)} cheaper than usual for ${MONTHS[first.month - 1]}.`,
    eyebrow: "Price-drop tip",
    heading: one ? `${first.d.name} is ${fmt(first.saves)} cheaper than usual` : `${a.drops.length} places you saved just got cheaper`,
    name: a.who,
    intro: ["Flights to places you saved are well below what they usually cost. We compared today's cheapest return fare with the usual price we have seen for the same month."],
    blocks: [
      ...a.drops.map((x): Block => ({ type: "summary", title: `${x.o.name} to ${x.d.name}, ${MONTHS[x.month - 1]} ${x.year}`, rows: [
        ["Now from", `${fmt(x.price)} return, per person`],
        ["Usually", fmt(x.usual)],
        ["You save", `${fmt(x.saves)} (${x.pct}% less)`],
        ["Stops", x.stops === 0 ? "Non-stop" : `${x.stops} stop${x.stops > 1 ? "s" : ""}`],
      ] })),
      { type: "note", tone: "warn", text: "Fares change quickly and can sell out. Check the final price on the booking page before you pay. The usual price is the middle of what we saw over the last month, not a promise." },
    ],
    cta: { label: "See the fare", href: first.link || `${SITE}/#from=${first.o.id}&trip=${first.d.id}` },
    secondary: { label: "Plan this trip on Pocketways", href: `${SITE}/#from=${first.o.id}&trip=${first.d.id}` },
    unsubscribe: a.unsub,
  });
  return { subject: `${greet(a.who)}${one ? `${first.d.name} is ${fmt(first.saves)} cheaper than usual` : `${a.drops.length} places you saved just got cheaper`}`, ...mail };
}
