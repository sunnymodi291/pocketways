/**
 * The funnel engine: pure functions, no database. A visit is the list of things one browser tab did, each with the
 * number of seconds since the visit began. A funnel is an ordered list of those things; a visit reaches step N only if
 * it did steps 1..N in that order (and, optionally, all within a time window counted from step 1).
 */
export type Visit = {
  id: string;
  /** when the visit began (unix seconds) */
  start: number;
  source: string;
  device: string;
  /** event name -> seconds since the visit began */
  at: Record<string, number>;
};

export type StepResult = {
  id: string;
  count: number;
  /** share of those who did the step before (100 for the first) */
  fromPrev: number;
  /** share of those who started */
  fromFirst: number;
  /** people lost between the step before and this one */
  lost: number;
  /** middle and average seconds from the step before to this one, for those who made it (null for the first or when nobody did) */
  median: number | null;
  average: number | null;
};

export type FunnelResult = {
  steps: StepResult[];
  started: number;
  done: number;
  /** done / started, as a percent */
  rate: number;
  /** middle seconds from step 1 to the last step, for those who finished */
  medianTotal: number | null;
  /** seconds from step 1 to the last step, one per finished visit */
  totals: number[];
  /** how far each visit got: the number of steps it completed (0 when it never did step 1) */
  reached: Map<string, number>;
};

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
};

/** Works out how far one visit gets, and the time of each step it completed. */
function walk(v: Visit, steps: string[], windowSecs: number): number[] {
  const times: number[] = [];
  for (let i = 0; i < steps.length; i++) {
    const t = v.at[steps[i]];
    if (t === undefined) break;
    if (i > 0 && t < times[i - 1]) break; // out of order
    if (i > 0 && windowSecs > 0 && t - times[0] > windowSecs) break; // too late
    times.push(t);
  }
  return times;
}

export function computeFunnel(visits: Visit[], steps: string[], windowSecs = 0): FunnelResult {
  const counts = steps.map(() => 0);
  const gaps: number[][] = steps.map(() => []);
  const totals: number[] = [];
  const reached = new Map<string, number>();
  for (const v of visits) {
    const times = walk(v, steps, windowSecs);
    reached.set(v.id, times.length);
    times.forEach((t, i) => { counts[i]++; if (i > 0) gaps[i].push(t - times[i - 1]); });
    if (times.length === steps.length && steps.length > 1) totals.push(times[times.length - 1] - times[0]);
  }
  const started = counts[0] ?? 0;
  const done = counts[steps.length - 1] ?? 0;
  const pct = (n: number, of: number) => (of > 0 ? (n / of) * 100 : 0);
  return {
    steps: steps.map((id, i) => ({
      id,
      count: counts[i],
      fromPrev: i ? pct(counts[i], counts[i - 1]) : started ? 100 : 0,
      fromFirst: pct(counts[i], started),
      lost: i ? Math.max(0, counts[i - 1] - counts[i]) : 0,
      median: i ? median(gaps[i]) : null,
      average: i && gaps[i].length ? Math.round(gaps[i].reduce((a, b) => a + b, 0) / gaps[i].length) : null,
    })),
    started,
    done,
    rate: pct(done, started),
    medianTotal: median(totals),
    totals,
    reached,
  };
}

/** Splits visits by a property and runs the funnel for each group, biggest group first. */
export function breakdown(visits: Visit[], steps: string[], windowSecs: number, by: "source" | "device", cap = 10) {
  const groups = new Map<string, Visit[]>();
  for (const v of visits) { const k = v[by]; (groups.get(k) ?? groups.set(k, []).get(k)!).push(v); }
  return [...groups.entries()]
    .map(([key, list]) => { const r = computeFunnel(list, steps, windowSecs); return { key, counts: r.steps.map((s) => s.count), started: r.started, done: r.done, rate: r.rate, medianTotal: r.medianTotal }; })
    .filter((g) => g.started > 0)
    .sort((a, b) => b.started - a.started || b.done - a.done)
    .slice(0, cap);
}

/** Buckets for "how long did people take from the first step to the last". Seconds in, labelled bars out. */
export const TIME_BUCKETS: { label: string; max: number }[] = [
  { label: "< 10s", max: 10 }, { label: "10-30s", max: 30 }, { label: "30s-1m", max: 60 }, { label: "1-2m", max: 120 },
  { label: "2-5m", max: 300 }, { label: "5-15m", max: 900 }, { label: "15-60m", max: 3600 }, { label: "1h+", max: Infinity },
];
export function histogram(totals: number[]) {
  const out = TIME_BUCKETS.map((b) => ({ label: b.label, n: 0 }));
  for (const t of totals) out[TIME_BUCKETS.findIndex((b) => t < b.max)].n++;
  return out;
}

/** The event names a funnel can be built from, with the label shown to the admin. Order is the natural journey. */
export const EVENT_LABEL: Record<string, string> = {
  visit: "Visited the site",
  trip: "Opened a trip",
  fare: "Saw a live fare",
  book: "Clicked Book",
  share: "Shared a trip link",
  alert: "Set a fare alert",
  remind: "Set a trip reminder",
  pack: "Shared a packing list",
  hub: "Started a group trip",
  hubinvite: "Invited friends to a group trip",
  hubvote: "Voted in a group trip",
  tips: "Turned on price-drop tips",
  leave: "Used the leave planner",
  install: "Installed the app",
  push: "Turned on notifications",
};
export const EVENTS = Object.keys(EVENT_LABEL);

/** Ready-made funnels. */
export const PRESETS: { name: string; steps: string[] }[] = [
  { name: "Booking journey", steps: ["visit", "trip", "fare", "book"] },
  { name: "Trip to shared link", steps: ["visit", "trip", "share"] },
  { name: "Fare to alert", steps: ["trip", "fare", "alert"] },
  { name: "Planning tools", steps: ["trip", "remind", "pack"] },
  { name: "Group trip organiser", steps: ["visit", "hub", "hubinvite"] },
  { name: "Friend voting", steps: ["visit", "hubvote"] },
  { name: "Leave planner to group trip", steps: ["leave", "hub", "hubinvite"] },
];
