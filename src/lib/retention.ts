/**
 * Retention and cohorts, worked out from devices that pressed Allow (the only ones with a random device id). A cohort is
 * the devices first seen in one week; retention is the share of them that came back in each later week. Pure functions.
 * Weeks start on Monday in Indian time.
 */
export type Row = { pid: string; vid: string; at: number; k: "v" | "c" | "d" };

const DAY = 86_400;
const IST = 19_800;
/** Monday-based week number of a moment (Indian time). */
export const weekOf = (at: number) => Math.floor((Math.floor((at + IST) / DAY) + 3) / 7);
/** The Monday of a week, as YYYY-MM-DD. */
export const weekStart = (wk: number) => new Date((wk * 7 - 3) * DAY * 1000).toISOString().slice(0, 10);

export type Cohort = { start: string; size: number; /** share (0-100) that came back, by weeks after the first; null when that week has not happened yet */ retained: (number | null)[]; counts: (number | null)[] };
export type Retention = {
  cohorts: Cohort[];
  /** average share of devices that came back the week after they were first seen (only cohorts old enough) */
  week1: number | null;
  devices: number;
  weekly: { start: string; active: number; fresh: number; returning: number }[];
  /** how many different days each device visited on: just one, two, or three and more */
  visitDays: { one: number; two: number; many: number };
  /** do people who do more on their first visit come back more? */
  byFirstVisit: { engaged: { size: number; week1: number | null }; light: { size: number; week1: number | null } };
};

export function retention(rows: Row[], now: number, maxWeeks = 12): Retention {
  const cur = weekOf(now);
  const first = new Map<string, number>(); // device -> first moment
  const weeks = new Map<string, Set<number>>();
  const firstVid = new Map<string, { vid: string; at: number }>();
  const clicks = new Map<string, number>(); // `${pid}:${vid}` -> clicks
  for (const r of rows) {
    if (r.at < (first.get(r.pid) ?? Infinity)) first.set(r.pid, r.at);
    (weeks.get(r.pid) ?? weeks.set(r.pid, new Set()).get(r.pid)!).add(weekOf(r.at));
    const f = firstVid.get(r.pid);
    if (!f || r.at < f.at) firstVid.set(r.pid, { vid: r.vid, at: r.at });
    if (r.k === "c") clicks.set(`${r.pid}:${r.vid}`, (clicks.get(`${r.pid}:${r.vid}`) ?? 0) + 1);
  }

  const days = new Map<string, Set<number>>();
  for (const r of rows) (days.get(r.pid) ?? days.set(r.pid, new Set()).get(r.pid)!).add(Math.floor((r.at + IST) / DAY));
  const visitDays = { one: 0, two: 0, many: 0 };
  for (const set of days.values()) { if (set.size >= 3) visitDays.many++; else if (set.size === 2) visitDays.two++; else visitDays.one++; }

  const byCohort = new Map<number, string[]>();
  for (const [pid, at] of first) { const w = weekOf(at); (byCohort.get(w) ?? byCohort.set(w, []).get(w)!).push(pid); }

  const cohorts: Cohort[] = [...byCohort.keys()].sort((a, b) => b - a).slice(0, maxWeeks).map((w0) => {
    const pids = byCohort.get(w0)!;
    const span = Math.min(maxWeeks - 1, cur - w0);
    const counts: (number | null)[] = [], retained: (number | null)[] = [];
    for (let i = 0; i < maxWeeks; i++) {
      if (i > span) { counts.push(null); retained.push(null); continue; }
      const n = pids.filter((p) => weeks.get(p)!.has(w0 + i)).length;
      counts.push(n); retained.push((n / pids.length) * 100);
    }
    return { start: weekStart(w0), size: pids.length, retained, counts };
  }).sort((a, b) => (a.start < b.start ? -1 : 1));

  const aged = cohorts.filter((c) => c.counts[1] !== null);
  const week1 = aged.length ? (aged.reduce((s, c) => s + (c.counts[1] ?? 0), 0) / aged.reduce((s, c) => s + c.size, 0)) * 100 : null;

  const weekly: Retention["weekly"] = [];
  for (let w = cur - maxWeeks + 1; w <= cur; w++) {
    let active = 0, fresh = 0;
    for (const [pid, set] of weeks) if (set.has(w)) { active++; if (weekOf(first.get(pid)!) === w) fresh++; }
    weekly.push({ start: weekStart(w), active, fresh, returning: active - fresh });
  }

  const split = { engaged: { size: 0, back: 0 }, light: { size: 0, back: 0 } };
  for (const [pid, at] of first) {
    const w0 = weekOf(at);
    if (w0 >= cur) continue; // no chance to come back yet
    const f = firstVid.get(pid)!;
    const g = (clicks.get(`${pid}:${f.vid}`) ?? 0) >= 3 ? split.engaged : split.light;
    g.size++; if (weeks.get(pid)!.has(w0 + 1)) g.back++;
  }
  const rate = (g: { size: number; back: number }) => ({ size: g.size, week1: g.size ? (g.back / g.size) * 100 : null });

  return { cohorts, week1, devices: first.size, weekly, visitDays, byFirstVisit: { engaged: rate(split.engaged), light: rate(split.light) } };
}
