import { groqCall } from "./ai";
import { isCovered } from "./coverage";
import { DISH_KINDS, dishCoverage } from "./dishes";
import type { Destination } from "./types";

const CLIMATES = ["beach", "desert", "gulf", "high", "hill", "plain", "trop"];
const GROUPS = ["friends", "couple", "family", "solo"];

export interface DraftInput { name: string; state?: string; country?: string; intl: boolean; lat?: number; lng?: number }
export interface Draft { fill: Record<string, unknown>; notes: string[] }

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown, n: number, max: number) =>
  Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : [];
const num = (v: unknown, lo: number, hi: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
};

/** Turns what the model wrote into form values, keeping only what is valid and in a sensible range. */
export function sanitizeDraft(raw: unknown, ctx: { vibeIds: string[]; intl: boolean }): Draft {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const fill: Record<string, unknown> = {};
  const notes: string[] = [];
  const put = (k: string, v: unknown) => { if (v !== null && v !== "" && !(Array.isArray(v) && !v.length)) fill[k] = v; };

  put("desc", str(r.desc, 400));
  put("hl", list(r.hl, 10, 140));
  put("eat", list(r.eat, 8, 80));
  put("tips", list(r.tips, 6, 160));
  put("skip", list(r.skip, 4, 160));
  put("near", str(r.near, 120));
  put("tags", list(r.tags, 6, 30).map((t) => t.toLowerCase()).filter((t) => ctx.vibeIds.includes(t)));
  put("for", list(r.for, 4, 12).map((t) => t.toLowerCase()).filter((t) => GROUPS.includes(t)));
  const clim = str(r.clim, 10).toLowerCase();
  if (CLIMATES.includes(clim)) fill.clim = clim;

  // costs in INR for the budget stay style
  const hi = ctx.intl ? 60000 : 15000;
  for (const [k, lo, max] of [["stay", 300, hi], ["food", 100, ctx.intl ? 8000 : 3000], ["local", 100, ctx.intl ? 10000 : 5000], ["act", 0, ctx.intl ? 10000 : 5000]] as const) {
    const n = num(r[k], lo, max);
    if (n !== null) fill[k] = String(Math.round(n / 50) * 50);
  }
  const rating = num(r.rating, 3, 5);
  if (rating !== null) fill.rating = String(Math.round(rating * 10) / 10);
  for (const k of ["rail", "air"] as const) {
    if (r[k] === null) fill[k] = ""; // not possible
    else { const n = num(r[k], 0, 2500); if (n !== null) fill[k] = String(Math.round(n)); }
  }
  const iata = str(r.iata, 10).toUpperCase(); // not cut short, so a long wrong answer is rejected rather than trimmed into a wrong code
  if (/^[A-Z]{3}$/.test(iata)) { fill.iata = iata; notes.push(`AI suggested the airport code ${iata}. Please check it.`); }
  for (const k of ["kids", "noKids", "easy", "offbeat"] as const) if (r[k] === true) fill[k] = true;
  if (ctx.intl) {
    if (r.visaEasy === true) fill.visaEasy = true;
    put("visa", str(r.visa, 160));
  }

  const hl = (fill.hl as string[] | undefined)?.length ?? 0, eat = (fill.eat as string[] | undefined)?.length ?? 0;
  if (hl < 3) notes.push("The AI gave fewer than three highlights, so the day-by-day plan will be thin. Add more.");
  if (eat < 3) notes.push("The AI gave fewer than three dishes. Add more so every meal has a suggestion.");
  else {
    const c = dishCoverage((fill.eat as string[]) ?? []);
    if (!c.ok) notes.push(`The AI left out: ${c.missing.map((m) => DISH_KINDS.find((k) => k.id === m)!.label.toLowerCase()).join(", ")}. Use "Suggest the missing ones" or add them yourself.`);
  }
  return { fill, notes };
}

/** One real entry from the catalog, shown to the model so the new one is written in the same style. */
const example = (d: Destination) =>
  JSON.stringify({ desc: d.desc, tags: d.tags, for: d.for, clim: d.clim, stay: d.stay, food: d.food, local: d.local, act: d.act, rail: d.rail, air: d.air, rating: d.rating, hl: d.hl, eat: d.eat, tips: d.tips, skip: d.skip, near: d.near });

const SYSTEM = `You write travel guide data for Pocketways, a budget trip planner for Indian travellers. Reply with one JSON object only, no other text.
Be accurate and specific. Never invent places, dishes or prices you are not fairly sure about; prefer well-known real ones.
All money is in Indian rupees (INR) for the BUDGET style of travel: "stay" is one budget double room per night, "food" is per person per day, "local" is local transport for one vehicle per day, "act" is activities per person per day.
"rail" and "air" are road kilometres from the place to the nearest useful railway station and airport (0 if it is right there, null if there is none).
"hl" are 6 to 9 short real sights or things to do, each under 90 characters, in a sensible order. "eat" are 6 to 8 real local dishes or drinks, with the dish name only. It MUST include 2 vegetarian dishes, 2 non-vegetarian dishes (fish, meat, chicken or egg; if the place has few, pick the best known ones) and 1 or 2 sweets, snacks or drinks (such as a dessert, chai, lassi or street snack). "tips" are 3 to 5 practical tips. "skip" are 1 to 3 things to avoid. "near" is one real nearby place for a day trip, with travel time. "desc" is one sentence of at most 140 characters.
"tags" use only these vibe names: {VIBES}. "for" uses only: friends, couple, family, solo. "clim" is one of: beach, desert, gulf, high, hill, plain, trop. "rating" is between 3.8 and 4.8. "iata" is the three-letter code of the nearest airport. Add true flags only when they clearly apply: kids, noKids, easy, offbeat{VISA}.
Use exactly these keys: desc, tags, for, clim, stay, food, local, act, rail, air, iata, rating, hl, eat, tips, skip, near, kids, noKids, easy, offbeat{VISAKEYS}.`;

/** Asks the model to write the guide content and costs for a place. Says why when it could not. */
export async function draftDestination(input: DraftInput, ctx: { vibeIds: string[]; example?: Destination }): Promise<Draft | { error: string }> {
  const system = SYSTEM.replace("{VIBES}", ctx.vibeIds.join(", ")).replace("{VISA}", input.intl ? ", visaEasy" : "").replace("{VISAKEYS}", input.intl ? ", visaEasy, visa (one line about visa for Indian passport holders)" : "");
  const place = [input.name, input.state, input.country].filter(Boolean).join(", ");
  const user = `Write the data for: ${place}${input.lat != null ? ` (latitude ${input.lat}, longitude ${input.lng})` : ""}.${ctx.example ? `\nHere is an existing entry, to match its style and level of detail (do not copy it):\n${example(ctx.example)}` : ""}`;
  const res = await groqCall(system, user, { source: "draft", note: "text" });
  if ("error" in res) return res;
  return sanitizeDraft(res.data, { vibeIds: ctx.vibeIds, intl: input.intl });
}

/**
 * `monthly` is the AI's estimate of how the year's visitors spread over the months (percent, January first, adding
 * up to 100) and `yearly` its rough count of visits in a year. Both are estimates from general knowledge, not counts.
 */
export interface Trend { name: string; region: string; countryCode: string; why: string; season: string; monthly?: number[]; yearly?: number }

/** Twelve non-negative numbers scaled to add up to 100, or undefined when the answer is not usable. */
export function cleanMonthly(v: unknown): number[] | undefined {
  if (!Array.isArray(v) || v.length !== 12) return undefined;
  const n = v.map((x) => (typeof x === "number" ? x : typeof x === "string" ? Number(x) : NaN));
  if (n.some((x) => !Number.isFinite(x) || x < 0)) return undefined;
  const sum = n.reduce((a, b) => a + b, 0);
  return sum > 0 ? n.map((x) => Math.round((x / sum) * 1000) / 10) : undefined;
}

/** Keeps well-formed suggestions that are not already covered by a destination we have, one per place. */
export function parseTrending(raw: unknown, existing: { id: string; name: string }[]): Trend[] {
  const arr = (raw && typeof raw === "object" ? (raw as { destinations?: unknown }).destinations : null) ?? [];
  if (!Array.isArray(arr)) return [];
  const seen = new Set<string>();
  const out: Trend[] = [];
  for (const x of arr) {
    const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
    const name = str(o.name, 60);
    const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!name || isCovered(name, existing) || seen.has(key)) continue;
    seen.add(key);
    const yearly = num(o.yearlyVisitors, 10_000, 300_000_000);
    out.push({ name, region: str(o.region, 60), countryCode: str(o.countryCode, 2).toUpperCase(), why: str(o.why, 160), season: str(o.season, 60), monthly: cleanMonthly(o.monthly), ...(yearly !== null ? { yearly: Math.round(yearly) } : {}) });
  }
  return out.slice(0, 15);
}
/** Destinations Indian travellers are heading to around now that are not covered yet, and how many ideas were checked. */
export async function suggestTrending(existing: { id: string; name: string }[], when = new Date()): Promise<{ trends: Trend[]; suggested: number } | { error: string }> {
  const month = when.toLocaleString("en-IN", { month: "long", year: "numeric" });
  const system = `You are a travel analyst for Pocketways, a budget trip planner for Indian travellers. Reply with one JSON object only: {"destinations":[{"name","region","countryCode","why","season","monthly","yearlyVisitors"}]}.
"name" is the well-known place name on its own (one place, not a bundle), "region" the state or region, "countryCode" the two-letter country code, "why" one short sentence on why Indian travellers are heading there around now (at most 120 characters), "season" the best months to go, like "Nov-Feb". "monthly" is an array of exactly 12 numbers: your best estimate of the percentage of the year's visitors who come in each month, January first, adding up to about 100. "yearlyVisitors" is your rough estimate of the number of tourist visits in a year, as a plain integer.
Only real leisure destinations that suit trips of 3 to 7 days. Mix famous places with rising or offbeat ones. Include about 10 in India and 6 abroad.
Never include any place, or any town or area close to one, from the exclusion list: those are already covered.`;
  const user = `It is ${month}. Which 16 destinations are trending with Indian travellers right now or are about to be in the next 2 to 3 months?\nExclusion list (already covered): ${existing.map((e) => e.name).join("; ")}`;
  const res = await groqCall(system, user, { maxTokens: 4000, timeoutMs: 40_000, fast: true, source: "draft", note: "place" });
  if ("error" in res) return res;
  const raw = (res.data as { destinations?: unknown })?.destinations;
  return { trends: parseTrending(res.data, existing), suggested: Array.isArray(raw) ? raw.length : 0 };
}