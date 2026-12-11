import { MONTHS, fmt, type TripState } from "./engine";
import type { Group, Mode, Tier } from "./types";

/**
 * Turns a sentence like "4 days, ₹25k, October, beaches" into trip filters. No server and no cost: plain rules that run
 * in the browser. For harder sentences the server may ask an AI (see api/assist), whose answer goes through `cleanFilters`.
 */
export type Filters = Partial<Pick<TripState, "from" | "budget" | "budgetMode" | "days" | "travelers" | "month" | "group" | "vibes" | "transport" | "maxTravel" | "scope" | "stay" | "kids" | "seniors" | "offbeat">>;
export interface Ctx { origins: { id: string; name: string }[]; vibes: { id: string; label: string }[] }

const MONTH_WORDS = MONTHS.map((m) => m.toLowerCase());
const GROUPS: Group[] = ["friends", "couple", "family", "solo"];
const MODES: Mode[] = ["flight", "train", "bus", "car"];
const TIERS: Tier[] = ["hostel", "budget", "mid", "luxury"];
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Words that mean the same mood, so "sea" finds the Beach vibe whatever the admin named it. */
const ALIASES = [
  ["beach", "beaches", "sea", "island", "islands", "coast", "sand"],
  ["hill", "hills", "mountain", "mountains", "snow", "himalaya", "hill station"],
  ["adventure", "trek", "trekking", "rafting", "thrill", "camping"],
  ["heritage", "history", "historic", "fort", "forts", "palace", "palaces", "culture", "cultural"],
  ["food", "foodie", "cuisine", "street food"],
  ["nightlife", "party", "clubs", "pubs"],
  ["nature", "wildlife", "forest", "safari", "lake", "lakes", "waterfall", "waterfalls", "greenery"],
  ["spiritual", "temple", "temples", "pilgrimage", "religious"],
  ["romantic", "honeymoon", "romance"],
  ["relax", "relaxing", "peaceful", "calm", "chill", "wellness", "spa"],
  ["shopping"],
];

const has = (t: string, w: string) => new RegExp(`(^|[^a-z])${w.replace(/\s+/g, "\\s+")}([^a-z]|$)`).test(t);

/** Reads a sentence into filters. Only what it recognises is returned. */
export function parseQuery(q: string, ctx: Ctx, now = new Date()): Filters {
  const t = " " + q.toLowerCase().replace(/(?<!\d),|,(?!\d)|;/g, " ").replace(/\s+/g, " ") + " ";
  const out: Filters = {};

  // budget: "₹25k", "25,000", "1 lakh", "under 30000". A bare small number is a day or people count, not money.
  const money = /(₹|rs\.?\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lacs?|l)?(?![\d])/g;
  for (const m of t.matchAll(money)) {
    const n = Number(m[2].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    const mult = !m[3] ? 1 : m[3] === "k" || m[3] === "thousand" ? 1000 : 100000;
    const v = n * mult;
    const after = t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 12);
    if (/^\s*(days?|nights?|people|persons|pax|adults|hours?|hrs?)\b/.test(after) && !m[1]) continue; // "4 days" is not money
    if ((m[1] || m[3] || n >= 1000) && v >= 1000 && v <= 5_000_000) { out.budget = Math.round(v); break; }
  }
  if (out.budget) {
    if (/\b(total|in all|overall|altogether|for the group)\b/.test(t)) out.budgetMode = "total";
    else if (/\b(per person|pp|each|a head|per head)\b/.test(t)) out.budgetMode = "pp";
  }

  // length of the trip
  const d = /(\d{1,2})\s*(?:-|\s)?\s*(days?|nights?)\b/.exec(t);
  if (d) out.days = clamp(Number(d[1]) + (d[2].startsWith("night") ? 1 : 0), 1, 15);
  else if (/long weekend/.test(t)) out.days = 4;
  else if (/\bweekend\b/.test(t)) out.days = 3;
  else {
    const w = /(?:(\d)|a|one|two)\s*weeks?\b/.exec(t);
    if (w) out.days = clamp((w[1] ? Number(w[1]) : /two/.test(w[0]) ? 2 : 1) * 7, 1, 15);
  }

  // month: "october", "in oct", "next month". "may" only counts when it is clearly the month.
  const i = MONTH_WORDS.findIndex((m, k) => m !== "may" ? has(t, m) || has(t, m.slice(0, 3)) : /(in|for|during|this|next|of)\s+may\b|\bmay\s+(trip|holiday|vacation|month)/.test(t) || k < 0);
  if (i >= 0) out.month = i + 1;
  else if (/\bnext month\b/.test(t)) out.month = (now.getMonth() + 1) % 12 + 1;
  else if (/\bthis month\b/.test(t)) out.month = now.getMonth() + 1;

  // who is going
  const ppl = /(\d{1,2})\s*(?:people|persons?|pax|adults|of us|friends|members|travell?ers|guys)\b/.exec(t) ?? /\bfor\s+(\d{1,2})\b(?!\s*(?:days?|nights?|k|lakh|hours?))/.exec(t);
  if (ppl) out.travelers = clamp(Number(ppl[1]), 1, 50);
  if (/\b(solo|alone|by myself|myself)\b/.test(t)) { out.group = "solo"; out.travelers = 1; }
  else if (/\b(couple|honeymoon|girlfriend|boyfriend|wife|husband|partner|anniversary)\b/.test(t)) { out.group = "couple"; out.travelers ??= 2; }
  else if (/\b(family|kids|children|parents)\b/.test(t)) { out.group = "family"; if (!out.travelers) out.travelers = 4; }
  else if (/\bfriends\b/.test(t)) out.group = "friends";
  if (/\b(kids|children|toddler|baby)\b/.test(t)) out.kids = true;
  if (/\b(parents|senior|seniors|elderly|grandparents|old age)\b/.test(t)) out.seniors = true;
  if (/\b(offbeat|hidden gem|unexplored|less crowded|off the beaten)\b/.test(t)) out.offbeat = true;

  // how they travel, and how far
  if (/\b(by flight|fly|flying|flight)\b/.test(t)) out.transport = "flight";
  else if (/\b(by train|train|rail)\b/.test(t)) out.transport = "train";
  else if (/\b(by bus|bus|volvo)\b/.test(t)) out.transport = "bus";
  else if (/\b(road trip|by road|drive|driving|by car|self drive)\b/.test(t)) out.transport = "car";
  const hrs = /(?:under|within|less than|max|upto|up to|below)\s*(\d{1,2})\s*(?:hours?|hrs?|h)\b/.exec(t);
  if (hrs) out.maxTravel = clamp(Number(hrs[1]), 2, 99);
  if (/\b(abroad|international|overseas|outside india|foreign)\b/.test(t)) out.scope = "intl";

  if (/\b(luxury|premium|5 star|five star|resort)\b/.test(t)) out.stay = "luxury";
  else if (/\b(hostel|backpack|backpacking|dorm)\b/.test(t)) out.stay = "hostel";
  else if (/\b(mid range|midrange|3 star|4 star|comfortable)\b/.test(t)) out.stay = "mid";

  // a starting city, only after "from" and the like, so a destination's name is not mistaken for it
  for (const o of ctx.origins) {
    const n = o.name.toLowerCase();
    if (new RegExp(`\\b(?:from|leaving|starting|starting from|out of|ex)\\s+${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(t)) { out.from = o.id; break; }
  }

  // moods: the vibe's own name, or a word that means the same
  const picked = new Set<string>();
  for (const v of ctx.vibes) {
    const keys = [v.id, ...v.label.toLowerCase().split(/[^a-z]+/)].filter((k) => k.length > 2).map((k) => k.toLowerCase());
    if (keys.some((k) => has(t, k) || has(t, k + "s") || has(t, k + "es"))) { picked.add(v.id); continue; }
    for (const g of ALIASES) {
      if (g.some((w) => keys.some((k) => k === w || k.startsWith(w) || w.startsWith(k))) && g.some((w) => has(t, w))) { picked.add(v.id); break; }
    }
  }
  if (picked.size) out.vibes = [...picked].slice(0, 4);
  return out;
}

/** Keeps only valid values, so an AI answer (or anything else) can never put the planner in a state it cannot show. */
export function cleanFilters(raw: unknown, ctx: Ctx): Filters {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Filters = {};
  const int = (v: unknown, lo: number, hi: number) => { const n = typeof v === "string" ? Number(v) : v; return typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : null; };
  if (typeof r.from === "string" && ctx.origins.some((o) => o.id === r.from)) out.from = r.from;
  const budget = int(r.budget, 1000, 5_000_000); if (budget !== null) out.budget = budget;
  if (r.budgetMode === "pp" || r.budgetMode === "total") out.budgetMode = r.budgetMode;
  const days = int(r.days, 1, 15); if (days !== null) out.days = days;
  const trav = int(r.travelers, 1, 50); if (trav !== null) out.travelers = trav;
  const month = int(r.month, 1, 12); if (month !== null) out.month = month;
  if (GROUPS.includes(r.group as Group)) out.group = r.group as Group;
  if (Array.isArray(r.vibes)) { const v = r.vibes.filter((x): x is string => typeof x === "string" && ctx.vibes.some((y) => y.id === x)).slice(0, 4); if (v.length) out.vibes = v; }
  if (MODES.includes(r.transport as Mode)) out.transport = r.transport as Mode;
  const mt = int(r.maxTravel, 2, 99); if (mt !== null) out.maxTravel = mt;
  if (r.scope === "india" || r.scope === "intl" || r.scope === "all") out.scope = r.scope;
  if (TIERS.includes(r.stay as Tier)) out.stay = r.stay as Tier;
  for (const k of ["kids", "seniors", "offbeat"] as const) if (r[k] === true) out[k] = true;
  return out;
}

/** What was understood, as short plain phrases for a toast and for chips. */
export function describe(f: Filters, ctx: Ctx): string[] {
  const p: string[] = [];
  if (f.from) p.push("from " + (ctx.origins.find((o) => o.id === f.from)?.name ?? f.from));
  if (f.budget) p.push(fmt(f.budget) + (f.budgetMode === "total" ? " total" : " per person"));
  if (f.days) p.push(`${f.days} days`);
  if (f.month) p.push(MONTHS[f.month - 1]);
  if (f.travelers) p.push(`${f.travelers} ${f.travelers === 1 ? "traveller" : "travellers"}`);
  else if (f.group) p.push(f.group);
  if (f.vibes?.length) p.push(f.vibes.map((id) => ctx.vibes.find((v) => v.id === id)?.label ?? id).join(" + "));
  if (f.transport) p.push("by " + f.transport);
  if (f.maxTravel) p.push(`under ${f.maxTravel} hours`);
  if (f.scope === "intl") p.push("abroad");
  if (f.stay && f.stay !== "budget") p.push(f.stay + " stay");
  if (f.kids) p.push("with kids");
  if (f.seniors) p.push("with seniors");
  if (f.offbeat) p.push("offbeat");
  return p;
}
