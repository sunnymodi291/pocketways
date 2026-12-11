/**
 * Group trip hub: one shared page for a trip with friends. People vote on where to go and when, the organiser locks the
 * winners, and the hub then points at the packing list and the cost-splitting sheet. Everything here is pure (no database),
 * so the rules are easy to test; the database part is in hub-server.ts.
 */
export const HUB_ID = /^[a-f0-9]{8}$/;
export const HUB_VOTER = /^[a-f0-9]{8,32}$/;
export const MAX_DEST = 8;
export const MAX_DATES = 6;
export const MAX_VOTERS = 60;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9-]{1,32}$/;

export interface DateOption { id: string; start: string; end: string }
export interface HubVote { name: string; dests: string[]; dates: string[]; at: number; /** where this person starts from, and what they can spend, so each place shows their own cost */ from?: string; budget?: number }
export type VoteMode = "single" | "multi";
export interface HubData {
  from: string;
  /** "single": each person backs one place and one date. "multi" (default, also for older trips): as many as they like. */
  mode?: VoteMode;
  dests: string[];
  dates: DateOption[];
  votes: Record<string, HubVote>;
  locked: { dest?: string; date?: string };
  splitId?: string;
  packId?: string;
}

const clean = (v: unknown, n: number) => [...String(v ?? "")].filter((c) => c >= " " && c !== "\u007f").join("").trim().slice(0, n);
export const cleanTitle = (v: unknown) => clean(v, 60);
export const cleanName = (v: unknown) => clean(v, 24);

/** a valid calendar day, "2026-12-25" */
export const isDay = (s: unknown): s is string => {
  if (typeof s !== "string" || !DAY.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

/** Checks what the organiser sent when starting a hub. Throws a message fit to show a person. */
export function parseNew(raw: unknown): { title: string; data: HubData } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = cleanTitle(b.title);
  if (!title) throw new HubError("give the trip a name");
  const from = typeof b.from === "string" && SLUG.test(b.from) ? b.from : "";
  if (!from) throw new HubError("pick where you are starting from");
  const dests = [...new Set((Array.isArray(b.dests) ? b.dests : []).filter((x): x is string => typeof x === "string" && SLUG.test(x)))].slice(0, MAX_DEST);
  const seen = new Set<string>();
  const dates: DateOption[] = [];
  for (const r of (Array.isArray(b.dates) ? b.dates : []).slice(0, MAX_DATES)) {
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    if (!isDay(o.start) || !isDay(o.end) || o.end < o.start || span(o.start, o.end) > 30) continue;
    const key = `${o.start}|${o.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dates.push({ id: `d${dates.length + 1}`, start: o.start, end: o.end });
  }
  if (dests.length < 1) throw new HubError("pick at least one place");
  const mode: VoteMode = b.mode === "single" ? "single" : "multi";
  return { title, data: { from, mode, dests, dates, votes: {}, locked: dests.length === 1 ? { dest: dests[0] } : {} } };
}

export class HubError extends Error {}

/** One person's vote, kept to the options that exist. An empty vote on both withdraws it. */
export function cleanVote(hub: HubData, raw: unknown, prev?: HubVote): { voter: string; vote: HubVote | null } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const voter = typeof b.voter === "string" && HUB_VOTER.test(b.voter) ? b.voter : "";
  if (!voter) throw new HubError("bad voter");
  const pick = (v: unknown, valid: string[]) => [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && valid.includes(x)))];
  const one = hub.mode === "single";
  const dests = pick(b.dests, hub.dests).slice(0, one ? 1 : undefined), dates = pick(b.dates, hub.dates.map((d) => d.id)).slice(0, one ? 1 : undefined);
  // a city and budget the request leaves out stay as they were; sending an empty city or 0 clears them
  const from = "from" in b ? (typeof b.from === "string" && SLUG.test(b.from) ? b.from : undefined) : prev?.from;
  const n = Math.round(Number(b.budget));
  const budget = "budget" in b ? (n >= 1000 && n <= 1_000_000 ? n : undefined) : prev?.budget;
  if (!dests.length && !dates.length && !from) return { voter, vote: null };
  return { voter, vote: { name: cleanName(b.name), dests, dates, at: Math.floor(Date.now() / 1000), ...(from ? { from } : {}), ...(from && budget ? { budget } : {}) } };
}

export interface Tally { id: string; n: number; names: string[] }
/** How many votes each option has, most first, ties kept in the order they were listed. */
export function tally(hub: HubData, kind: "dests" | "dates"): Tally[] {
  const ids = kind === "dests" ? hub.dests : hub.dates.map((d) => d.id);
  const out = ids.map((id) => ({ id, n: 0, names: [] as string[] }));
  let anon = 0;
  for (const v of Object.values(hub.votes)) {
    const name = v.name || `Friend ${++anon}`;
    for (const id of v[kind]) { const t = out.find((x) => x.id === id); if (t) { t.n++; t.names.push(name); } }
  }
  return out.map((t, i) => ({ t, i })).sort((a, b) => b.t.n - a.t.n || a.i - b.i).map((x) => x.t);
}

/** The option to suggest locking: the clear leader. Null when nobody voted or it is a tie at the top. */
export function leader(t: Tally[]): string | null {
  if (!t.length || t[0].n === 0) return null;
  return t[1] && t[1].n === t[0].n ? null : t[0].id;
}

/** What the organiser may lock: only options that exist. */
export function applyLock(hub: HubData, raw: unknown): HubData {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const locked = { ...hub.locked };
  if ("dest" in b) {
    if (b.dest === null) delete locked.dest;
    else if (typeof b.dest === "string" && hub.dests.includes(b.dest)) locked.dest = b.dest;
    else throw new HubError("that place is not on the list");
  }
  if ("date" in b) {
    if (b.date === null) delete locked.date;
    else if (typeof b.date === "string" && hub.dates.some((d) => d.id === b.date)) locked.date = b.date;
    else throw new HubError("those dates are not on the list");
  }
  return { ...hub, locked };
}

/** Where the trip stands, for the progress strip at the top of the page. */
export function progress(hub: HubData): { place: boolean; dates: boolean; packing: boolean; costs: boolean; done: number; of: number } {
  const place = !!hub.locked.dest;
  const dates = hub.dates.length === 0 ? false : !!hub.locked.date;
  const packing = !!hub.packId && place && dates, costs = !!hub.splitId;
  const steps = [place, ...(hub.dates.length ? [dates] : []), packing, costs];
  return { place, dates, packing, costs, done: steps.filter(Boolean).length, of: steps.length };
}

/** The message to share on WhatsApp. */
export const inviteText = (title: string, url: string, step: "vote" | "open" = "vote") =>
  step === "vote" ? `Let's plan "${title}" together. Vote on where to go and when (no sign-in needed): ${url}` : `"${title}" is on. Everything is here: ${url}`;
