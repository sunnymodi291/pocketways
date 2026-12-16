import { DESTINATIONS, ORIGINS, VIBES } from "../catalog-store";
import { defaultState, MONTHS, type Mode, type TripState } from "../engine";
import type { Destination, Group, Origin, Tier } from "../types";
import { ToolFail, type Ctx } from "./protocol";

/** Turns what a person or a model says ("Bangalore", "dec", "beaches") into the ids the trip engine uses. */

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "");

const ALIASES: Record<string, string> = {
  bangalore: "bengaluru", bombay: "mumbai", calcutta: "kolkata", madras: "chennai", newdelhi: "delhi", poona: "pune", cochin: "kochi",
  trivandrum: "thiruvananthapuram", benares: "varanasi", banaras: "varanasi", ladakh: "leh-ladakh", pondicherry: "puducherry", mysore: "mysuru",
};

function distance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 3) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

function pick<T extends { id: string; name: string }>(list: T[], raw: string): { hit?: T; suggestions: string[] } {
  const q0 = norm(raw);
  // an alias is only a second try: a place that really is in the catalog under the typed name wins
  const alias = ALIASES[q0];
  const keysOf = (x: T) => [norm(x.id), norm(x.name), norm(x.name.split(/[&,(]/)[0])];
  if (alias && !list.some((x) => keysOf(x).includes(q0)) && list.some((x) => keysOf(x).includes(norm(alias)))) return pick(list, alias);
  const q = q0;
  if (!q) return { suggestions: list.slice(0, 8).map((x) => x.name) };
  const keys = (x: T) => [norm(x.id), norm(x.name), norm(x.name.split(/[&,(]/)[0])];
  let hit = list.find((x) => keys(x).includes(q));
  if (!hit) {
    const starts = list.filter((x) => keys(x).some((k) => k.startsWith(q) || (q.length >= 4 && q.startsWith(k) && k.length >= 4)));
    if (starts.length === 1) hit = starts[0];
  }
  if (!hit) {
    const near = list.filter((x) => keys(x).some((k) => distance(k, q) <= (q.length > 6 ? 2 : 1)));
    if (near.length === 1) hit = near[0];
  }
  if (hit) return { hit, suggestions: [] };
  const like = list.filter((x) => keys(x).some((k) => k.includes(q) || q.includes(k))).map((x) => x.name);
  const close = list.map((x) => ({ x, d: Math.min(...keys(x).map((k) => distance(k, q))) })).sort((a, b) => a.d - b.d).slice(0, 5).map((o) => o.x.name);
  return { suggestions: [...new Set([...like, ...close])].slice(0, 6) };
}

export function origin(raw: unknown): Origin {
  const { hit, suggestions } = pick(ORIGINS, String(raw ?? ""));
  if (hit) return hit;
  throw new ToolFail(`"${String(raw)}" is not a starting city we cover.${suggestions.length ? ` Did you mean: ${suggestions.join(", ")}?` : ""} All cities: ${ORIGINS.map((o) => o.name).join(", ")}.`);
}

export function destination(raw: unknown): Destination {
  const { hit, suggestions } = pick(DESTINATIONS, String(raw ?? ""));
  if (hit) return hit;
  throw new ToolFail(`No destination matches "${String(raw)}".${suggestions.length ? ` Did you mean: ${suggestions.join(", ")}?` : ""} Use the list_catalog tool to browse every place.`);
}

export function destinations(raw: unknown[]): Destination[] {
  const seen = new Set<string>();
  const out: Destination[] = [];
  for (const r of raw) { const d = destination(r); if (!seen.has(d.id)) { seen.add(d.id); out.push(d); } }
  return out;
}

const MONTH_KEYS = MONTHS.map((m) => m.toLowerCase());
export function month(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null || raw === "") return fallback;
  if (typeof raw === "number" || /^\d+$/.test(String(raw).trim())) {
    const n = Number(raw);
    if (n >= 1 && n <= 12) return Math.round(n);
    throw new ToolFail(`"${String(raw)}" is not a month. Use 1 to 12, or a name such as "December".`);
  }
  const q = String(raw).trim().toLowerCase();
  const i = MONTH_KEYS.findIndex((m) => m === q || (q.length >= 3 && m.startsWith(q)));
  if (i >= 0) return i + 1;
  throw new ToolFail(`"${String(raw)}" is not a month. Use 1 to 12, or a name such as "December".`);
}

export function moods(raw: unknown): string[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: string[] = [], bad: string[] = [];
  for (const r of raw) {
    const q = norm(String(r));
    const forms = new Set([q, q.replace(/s$/, ""), q.replace(/es$/, "")]);
    const hit = VIBES.find((v) => [norm(v.id), norm(v.label)].some((k) => forms.has(k) || forms.has(k.replace(/s$/, "")) || forms.has(k.replace(/es$/, ""))));
    if (hit) { if (!out.includes(hit.id)) out.push(hit.id); } else bad.push(String(r));
  }
  if (bad.length) throw new ToolFail(`Unknown mood${bad.length > 1 ? "s" : ""}: ${bad.join(", ")}. Available moods: ${VIBES.map((v) => v.id).join(", ")}.`);
  return out.slice(0, 4);
}

/** The settings every trip tool shares. All optional; the engine's own defaults fill the gaps. */
export const TRIP_PROPS = {
  from: { type: "string", description: "Starting city, for example \"Mumbai\" or \"Bengaluru\". Default Mumbai. Use list_catalog to see all.", examples: ["Mumbai"] },
  budget_per_person: { type: "number", minimum: 1000, maximum: 1000000, description: "Budget for each traveller in Indian rupees, travel included. Default 15000.", examples: [15000] },
  days: { type: "integer", minimum: 1, maximum: 15, description: "Trip length in days, counting arrival and departure days. Default 4." },
  month: { type: "string", description: "Month of travel: 1 to 12 or a name like \"December\". Default is next month." },
  travelers: { type: "integer", minimum: 1, maximum: 10, description: "How many people travel. Rooms, local transport and car fuel are shared, so the cost per person drops with a group. Default 1." },
  group: { type: "string", enum: ["solo", "couple", "friends", "family"], description: "Who is going. Changes the room sharing and which places suit. Default: solo for one traveller, friends otherwise." },
  stay: { type: "string", enum: ["hostel", "budget", "mid", "luxury"], description: "Style of stay, which also sets the train class, meals and activities. Default budget." },
  transport: { type: "string", enum: ["any", "flight", "train", "bus", "car"], description: "Force one way of travelling. Default any: the best value is chosen." },
} as const;

export interface TripArgs {
  from?: string; budget_per_person?: number; days?: number; month?: string; travelers?: number; group?: Group; stay?: Tier; transport?: "any" | Mode;
  moods?: string[]; max_travel_hours?: number; scope?: "india" | "intl" | "all"; weather?: "any" | "cold" | "pleasant" | "warm";
  kids?: boolean; seniors?: boolean; offbeat?: boolean; sort?: "match" | "cheap" | "near" | "rating"; allow_over_budget?: boolean; include_off_season?: boolean;
}

export function tripState(a: TripArgs, ctx: Ctx): TripState {
  const now = ctx.now();
  const st = defaultState(now);
  st.from = a.from ? origin(a.from).id : "mumbai";
  st.budget = a.budget_per_person ?? 15000;
  st.budgetMode = "pp";
  st.days = a.days ?? 4;
  st.month = month(a.month, st.month);
  st.travelers = a.travelers ?? 1;
  st.group = a.group ?? (st.travelers === 1 ? "solo" : "friends");
  st.stay = a.stay ?? "budget";
  st.transport = a.transport ?? "any";
  st.vibes = moods(a.moods);
  st.maxTravel = a.max_travel_hours ?? 24;
  st.scope = a.scope ?? "india";
  st.weather = a.weather ?? "any";
  st.kids = !!a.kids;
  st.seniors = !!a.seniors;
  st.offbeat = !!a.offbeat;
  st.sort = a.sort ?? "match";
  st.stretch = !!a.allow_over_budget;
  st.hideOff = !a.include_off_season;
  return st;
}

/** The website's own link: it opens with these settings already applied, and on a place's page when one is given. */
export function siteLink(ctx: Ctx, st: TripState, trip?: string): string {
  const q = new URLSearchParams({ from: st.from, budget: String(st.budget), days: String(st.days), month: String(st.month), travelers: String(st.travelers) });
  if (st.vibes.length) q.set("vibes", st.vibes.join(","));
  if (trip) q.set("trip", trip);
  return `${ctx.site}/#${q.toString()}`;
}
