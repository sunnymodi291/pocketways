import type { Climate, Destination, Origin } from "./types";

/** A place found by name (Open-Meteo geocoding). */
export interface PlaceCandidate {
  name: string;
  /** state or region */
  admin1?: string;
  country: string;
  countryCode: string;
  lat: number;
  lng: number;
  elevation?: number;
  population?: number;
}

/** Monthly figures for a place (index 0 = January): mean temperature in C and total rain in mm. */
export interface MonthlyClimate { temp: number[]; rain: number[] }

export const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

/** An id that is not taken yet: "goa", then "goa-in", then "goa-2", "goa-3"... */
export function uniqueId(name: string, countryCode: string, taken: Iterable<string>) {
  const used = new Set(taken);
  const base = slugify(name) || "place";
  const tries = [base, `${base}-${countryCode.toLowerCase()}`.slice(0, 32)];
  for (const t of tries) if (!used.has(t)) return t;
  for (let i = 2; ; i++) { const t = `${base}-${i}`.slice(0, 32); if (!used.has(t)) return t; }
}

const rad = (d: number) => (d * Math.PI) / 180;
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The closest place we already know an airport code for. */
export type AirportLike = { iata?: string; name: string; lat: number; lng: number };
export function nearestAirport(p: { lat: number; lng: number }, known: AirportLike[]) {
  let best: { iata: string; name: string; km: number } | null = null;
  for (const k of known) {
    if (!k.iata) continue;
    const d = km(p, k);
    if (!best || d < best.km) best = { iata: k.iata, name: k.name, km: Math.round(d) };
  }
  return best;
}

/**
 * Best and worst months from monthly climate. Comfortable temperature with little rain is good; heavy rain, extreme
 * heat or deep cold is worth avoiding. Always returns at least three best months.
 */
export function seasons(c: MonthlyClimate) {
  const score = (m: number) => Math.abs(c.temp[m] - 23) / 8 + c.rain[m] / 120;
  const order = [...Array(12).keys()].sort((a, b) => score(a) - score(b));
  const comfy = order.filter((m) => c.temp[m] >= 14 && c.temp[m] <= 31 && c.rain[m] < 150);
  const best = (comfy.length >= 3 ? comfy : order.slice(0, 4)).map((m) => m + 1).sort((a, b) => a - b);
  const bad = [...Array(12).keys()].filter((m) => c.rain[m] > 300 || c.temp[m] > 35 || c.temp[m] < 2).map((m) => m + 1);
  const avoid = bad.filter((m) => !best.includes(m)).slice(0, 4);
  return { best, avoid };
}

/** A rough climate type from height above sea level and the year's weather. */
export function guessClimate(elevation: number | undefined, c: MonthlyClimate | null): Climate {
  const e = elevation ?? 0;
  if (e >= 3000) return "high";
  if (e >= 1200) return "hill";
  if (!c) return "plain";
  const rain = c.rain.reduce((a, b) => a + b, 0);
  const temp = c.temp.reduce((a, b) => a + b, 0) / 12;
  if (rain < 400) return "desert";
  if (temp > 26 && rain > 1500) return "trop";
  return "plain";
}

/**
 * Vibes for a new place: what its height and climate say (hills, snow, beach), plus what the places around it are
 * known for. A vibe is kept when two of the three closest destinations within 300 km share it. Only vibes that exist.
 */
export function suggestTags(p: { lat: number; lng: number; elevation?: number }, clim: Climate, destinations: Pick<Destination, "lat" | "lng" | "tags">[], vibeIds: string[]): string[] {
  const out: string[] = [];
  const add = (t: string) => { if (vibeIds.includes(t) && !out.includes(t)) out.push(t); };
  const e = p.elevation ?? 0;
  if (e >= 1200) { add("mountains"); add("nature"); }
  if (e >= 2500) add("snow");
  if (clim === "beach") add("beach");
  if (clim === "desert") add("adventure");
  const near = destinations.map((d) => ({ d, km: km(p, d) })).filter((x) => x.km <= 300).sort((a, b) => a.km - b.km).slice(0, 3);
  const count = new Map<string, number>();
  for (const { d } of near) for (const t of d.tags) count.set(t, (count.get(t) ?? 0) + 1);
  for (const [t] of [...count].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])) add(t);
  if (!out.length) add("nature");
  return out.slice(0, 4);
}

/** Starting costs in INR for the budget stay style, to be reviewed by a person. */
export const costDefaults = (intl: boolean) =>
  intl ? { stay: 3500, food: 1000, local: 2000, act: 1200 } : { stay: 1800, food: 600, local: 1200, act: 500 };

export interface Suggestion {
  /** fields to fill in the form, as the form holds them (numbers as text) */
  fill: Record<string, unknown>;
  /** things worth telling the admin about */
  notes: string[];
}

/** Everything we can work out about a new destination from where it is. */
/** `fillWithin`: an airport this close (km) is filled in automatically; further away it is only mentioned. */
export function suggestDestination(p: PlaceCandidate, climate: MonthlyClimate | null, known: AirportLike[], takenIds: string[], fillWithin = 60, extra?: { vibeIds: string[]; destinations: Pick<Destination, "lat" | "lng" | "tags">[] }): Suggestion {
  const intl = p.countryCode.toUpperCase() !== "IN";
  const notes: string[] = [];
  const fill: Record<string, unknown> = {
    id: uniqueId(p.name, p.countryCode, takenIds),
    name: p.name,
    state: p.admin1 || p.country,
    lat: String(Math.round(p.lat * 10000) / 10000),
    lng: String(Math.round(p.lng * 10000) / 10000),
    intl,
    clim: guessClimate(p.elevation, climate),
    desc: `${p.name}${p.admin1 ? `, ${p.admin1}` : ""}, ${p.country}. Write one or two sentences that sell the place.`,
    ...Object.fromEntries(Object.entries(costDefaults(intl)).map(([k, v]) => [k, String(v)])),
  };
  if (intl) fill.country = p.country;
  if (extra) {
    const tags = suggestTags(p, fill.clim as Climate, extra.destinations, extra.vibeIds);
    if (tags.length) { fill.tags = tags; notes.push(`Vibes set to ${tags.join(", ")} from the place and its neighbours. Check them: they decide which filters show this place.`); }
  }
  if (climate) {
    const s = seasons(climate);
    fill.best = s.best;
    fill.avoid = s.avoid;
  } else notes.push("Couldn't look up the weather, so pick the best months yourself.");
  const air = nearestAirport(p, known);
  if (air) {
    if (air.km <= fillWithin) { fill.iata = air.iata; notes.push(`Airport code set to ${air.iata} (${air.name}, about ${air.km} km away). Check it is the one people fly to.`); }
    else notes.push(`The nearest airport we know is ${air.name} (${air.iata}), about ${air.km} km away. Enter the right code if there is a closer one.`);
    if (air.km <= 300) fill.air = String(Math.round(air.km * 1.25));
  }
  notes.push("Costs are starting figures for a " + (intl ? "trip abroad" : "trip in India") + ". Please review them.");
  return { fill, notes };
}

export function suggestOrigin(p: PlaceCandidate, known: AirportLike[], takenIds: string[], fillWithin = 60): Suggestion {
  const notes: string[] = [];
  const fill: Record<string, unknown> = {
    id: uniqueId(p.name, p.countryCode, takenIds),
    name: p.name,
    lat: String(Math.round(p.lat * 10000) / 10000),
    lng: String(Math.round(p.lng * 10000) / 10000),
  };
  const air = nearestAirport(p, known);
  if (air && air.km <= fillWithin) { fill.iata = air.iata; notes.push(`Airport code set to ${air.iata} (${air.name}, about ${air.km} km away).`); }
  else notes.push(air ? `The nearest airport we know is ${air.name} (${air.iata}), about ${air.km} km away. Enter this city's airport code if it has one.` : "Enter this city's airport code if it has one.");
  return { fill, notes };
}