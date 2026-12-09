/**
 * Public holidays that make long weekends in India.
 *
 * The live list comes from Google's public India holiday calendar (see holiday-feed.ts). It covers many years
 * ahead and includes the festivals that move every year. This file is the fallback for when that feed cannot be
 * reached: fixed-date holidays are generated for any year, Good Friday is calculated, and the few lunar festivals
 * in MOVING are listed by hand. The planner shows a "check the date" note on moving festivals.
 */
export interface Holiday {
  /** YYYY-MM-DD */
  date: string;
  name: string;
  /** follows the lunar calendar, so the exact day can differ by region or announcement */
  moves?: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Easter Sunday (Anonymous Gregorian algorithm). */
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

/** Fallback only: festivals that move with the lunar calendar, for when the live feed is unavailable. */
const MOVING: Holiday[] = [
  { date: "2026-11-08", name: "Diwali", moves: true },
  { date: "2027-03-22", name: "Holi", moves: true },
  { date: "2027-10-09", name: "Dussehra", moves: true },
  { date: "2027-10-29", name: "Diwali", moves: true },
];

export function holidaysForYear(y: number): Holiday[] {
  const gf = addDays(easter(y), -2);
  return [
    { date: `${y}-01-26`, name: "Republic Day" },
    { date: ymd(gf), name: "Good Friday" },
    { date: `${y}-08-15`, name: "Independence Day" },
    { date: `${y}-10-02`, name: "Gandhi Jayanti" },
    { date: `${y}-12-25`, name: "Christmas" },
    ...MOVING.filter((h) => h.date.startsWith(String(y))),
  ];
}

export interface Break {
  start: Date;
  end: Date;
  /** days away, counting both ends */
  days: number;
  /** working days you would take off to make it work (0 or 1) */
  leave: Date[];
  holidays: Holiday[];
}

/** Holidays for one year. A year the live feed covers uses the feed; any other year uses the built-in rules. */
function holidaysFor(y: number, feed: Holiday[]): Holiday[] {
  const live = feed.filter((h) => h.date.startsWith(String(y)));
  return live.length >= 5 ? live : holidaysForYear(y);
}

/**
 * Upcoming breaks of three or more days built around a holiday, for any year. Pass the live `feed` when you have it.
 * Includes "bridge" breaks: a holiday next to one working day that, taken off, joins it to a weekend.
 */
export function upcomingBreaks(now = new Date(), months = 12, feed: Holiday[] = []): Break[] {
  const today = startOfDay(now);
  const horizon = addDays(today, months * 31);
  const all = new Map<string, Holiday>();
  for (let y = today.getFullYear(); y <= horizon.getFullYear(); y++) for (const h of holidaysFor(y, feed)) all.set(h.date, h);
  const isOff = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || all.has(ymd(d));

  const found = new Map<string, Break>();
  const consider = (start: Date, end: Date, leave: Date[]) => {
    const days = Math.round((end.getTime() - start.getTime()) / 864e5) + 1;
    if (days < (leave.length ? 4 : 3) || start < today || start > horizon) return;
    const key = `${ymd(start)}|${ymd(end)}`;
    const hs: Holiday[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) { const h = all.get(ymd(d)); if (h) hs.push(h); }
    const prev = found.get(key);
    if (!prev || leave.length < prev.leave.length) found.set(key, { start, end, days, leave, holidays: hs });
  };

  for (const h of all.values()) {
    const hd = parseYmd(h.date);
    if (hd < today || hd > horizon) continue;
    // the run of days off around the holiday
    let s = hd, e = hd;
    while (isOff(addDays(s, -1))) s = addDays(s, -1);
    while (isOff(addDays(e, 1))) e = addDays(e, 1);
    consider(s, e, []);
    // bridge before: one working day, then more days off
    const lb = addDays(s, -1);
    if (!isOff(lb) && isOff(addDays(lb, -1))) {
      let bs = lb;
      while (isOff(addDays(bs, -1))) bs = addDays(bs, -1);
      consider(bs, e, [lb]);
    }
    // bridge after
    const la = addDays(e, 1);
    if (!isOff(la) && isOff(addDays(la, 1))) {
      let be = la;
      while (isOff(addDays(be, 1))) be = addDays(be, 1);
      consider(s, be, [la]);
    }
  }
  return [...found.values()].sort((a, b) => a.start.getTime() - b.start.getTime());
}

export const breakName = (b: Break) => {
  const names = [...new Set(b.holidays.map((h) => h.name))];
  return names.join(" + ") + (b.days >= 5 ? " break" : " long weekend");
};
/**
 * Leave planner: the best runs of days off in the next `months` months for someone who can take up to `maxLeave` working
 * days off. Every run is built around at least one public holiday, starts and ends on a day that is off anyway (a leave day
 * is never wasted at the edge), and uses only the leave days it needs. A run is dropped when another run covers it with no
 * more leave. Sorted by start date; use `bestFirst` to rank by how much time off you get.
 */
export function leaveWindows(now = new Date(), months = 12, feed: Holiday[] = [], maxLeave = 2): Break[] {
  const today = startOfDay(now);
  const horizon = addDays(today, months * 31);
  const all = new Map<string, Holiday>();
  for (let y = today.getFullYear(); y <= horizon.getFullYear() + 1; y++) for (const h of holidaysFor(y, feed)) all.set(h.date, h);
  const isOff = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || all.has(ymd(d));

  const found = new Map<string, Break>();
  for (let s = today; s <= horizon; s = addDays(s, 1)) {
    if (!isOff(s) || isOff(addDays(s, -1)) && addDays(s, -1) >= today) continue; // begin at the start of a run of days off
    let e = s, used = 0;
    // walk forward, spending a leave day on each working day, until the leave runs out
    for (let d = addDays(s, 1); d <= addDays(horizon, 14); d = addDays(d, 1)) {
      if (!isOff(d)) { if (used >= maxLeave) break; used++; }
      e = d;
    }
    while (!isOff(e) && e > s) { e = addDays(e, -1); used--; } // never end on a leave day
    const leave: Date[] = [];
    const hs: Holiday[] = [];
    for (let d = s; d <= e; d = addDays(d, 1)) { if (!isOff(d)) leave.push(d); const h = all.get(ymd(d)); if (h) hs.push(h); }
    const days = Math.round((e.getTime() - s.getTime()) / 864e5) + 1;
    if (!hs.length || days < (leave.length ? 4 : 3)) continue;
    found.set(`${ymd(s)}|${ymd(e)}`, { start: s, end: e, days, leave, holidays: hs });
  }
  const list = [...found.values()];
  return list
    .filter((w) => !list.some((o) => o !== w && o.start <= w.start && o.end >= w.end && o.leave.length <= w.leave.length && (o.start < w.start || o.end > w.end || o.leave.length < w.leave.length)))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Orders breaks by the time off you get, then the least leave, then soonest. */
export const bestFirst = (list: Break[]): Break[] => [...list].sort((a, b) => b.days - a.days || a.leave.length - b.leave.length || a.start.getTime() - b.start.getTime());

export type Crowd = { level: "high" | "medium" | "low"; why: string };
const BIG = /diwali|deepavali|holi|christmas|dussehra|durga|navratri|ganesh|eid|onam|pongal|new year/i;
/**
 * How busy the trains, flights and hotels are likely to be for a break. A rule of thumb from the holidays inside it, not live
 * demand: festival breaks and the Christmas to New Year stretch fill early, long breaks fill more than short ones.
 */
export function crowdOf(b: Break): Crowd {
  const festival = b.holidays.find((h) => BIG.test(h.name));
  const nye = (b.start.getMonth() === 11 && b.end.getDate() >= 24) || (b.end.getMonth() === 0 && b.end.getDate() <= 3) || (b.start.getMonth() === 11 && b.start.getDate() >= 24);
  if (festival) return { level: "high", why: `${festival.name} fills trains, flights and hotels early. Book 6 to 8 weeks ahead; fares are usually higher.` };
  if (nye) return { level: "high", why: "The Christmas and New Year stretch is the busiest of the year. Book early; fares are usually higher." };
  if (b.days >= 5) return { level: "medium", why: "A long break: popular routes sell out. Book a few weeks ahead." };
  if (b.days >= 4) return { level: "medium", why: "A four-day break is popular for short trips. Book 2 to 3 weeks ahead." };
  return { level: "low", why: "Usually quieter than festival breaks, but weekend trains can still fill." };
}
