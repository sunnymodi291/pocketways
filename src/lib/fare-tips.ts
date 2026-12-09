/**
 * Proactive price-drop tips. For a route and month the app remembers the cheapest fare it saw each day (fare_history).
 * A tip is worth sending when today's fare is clearly below what that route usually costs: the middle value of the
 * earlier days. Pure code, so the rule is easy to test; the daily job is in fare-tip-job.ts.
 */
export const MIN_HISTORY = 4; // days of earlier prices needed before we call anything "usual"
export const WINDOW_DAYS = 30; // only recent prices count as usual
export const MIN_PCT = 12; // at least this much below usual...
export const MIN_SAVE = 1500; // ...and at least this many rupees, so small wobbles stay quiet
export const REPEAT_DAYS = 14; // the same route and month is not mentioned again within this many days

export interface Drop { price: number; usual: number; saves: number; pct: number }

const median = (n: number[]) => {
  const s = [...n].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const dayNo = (s: string) => Math.round(Date.parse(s + "T00:00:00Z") / 864e5);

/** `history` is the earlier days for this route and month (today's row, if there is one, is ignored). */
export function findDrop(history: { day: string; price: number }[], today: string, price: number): Drop | null {
  const t = dayNo(today);
  const prior = history.filter((h) => h.day < today && t - dayNo(h.day) <= WINDOW_DAYS && h.price > 0).map((h) => h.price);
  if (prior.length < MIN_HISTORY || !(price > 0)) return null;
  const usual = median(prior);
  const saves = usual - price;
  const pct = Math.round((saves / usual) * 100);
  return saves >= MIN_SAVE && pct >= MIN_PCT ? { price, usual, saves, pct } : null;
}

/** The next months to look at: the two after this one, as { month 1-12, year, ym "2027-01" }. */
export function monthsAhead(today: string, count = 2): { month: number; year: number; ym: string }[] {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  return Array.from({ length: count }, (_, i) => {
    const k = m + i + 1;
    const year = y + Math.floor((k - 1) / 12), month = ((k - 1) % 12) + 1;
    return { month, year, ym: `${year}-${String(month).padStart(2, "0")}` };
  });
}

/** True when this route and month was already mentioned recently. */
export const mentionedRecently = (sent: Record<string, string>, key: string, today: string) => !!sent[key] && dayNo(today) - dayNo(sent[key]) < REPEAT_DAYS;
