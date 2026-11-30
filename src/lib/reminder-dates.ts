/** Today in India as YYYY-MM-DD: trips and reminders are counted in Indian dates. */
export const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const toUtc = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d); };

/** Whole days from `b` to `a` (a minus b). */
export const diffDays = (a: string, b: string) => Math.round((toUtc(a) - toUtc(b)) / 864e5);

export const addDaysStr = (s: string, n: number) => new Date(toUtc(s) + n * 864e5).toISOString().slice(0, 10);