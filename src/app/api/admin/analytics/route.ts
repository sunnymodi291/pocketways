import { desc, gte, sql } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { affiliateClicks, authUsers, funnelEvents, polls, reminders, sharedTrips, splitGroups, tripBookings, userData } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { emailUsage } from "@/lib/email-stats";
import { fail, ok } from "@/lib/http";
import { memo } from "@/lib/memo";
import { travelpayoutsRevenue } from "@/lib/travelpayouts-revenue";

export const dynamic = "force-dynamic";
const DAY = 86_400;
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
const rowsOf = <T,>(r: unknown): T[] => (Array.isArray(r) ? r : (r as { rows: T[] }).rows) as T[];
const KINDS = ["Shared trip links", "Split sheets", "Group polls", "Reminders and alerts", "Bookings saved"];

/**
 * How the product is used, for the last 7, 30 or 90 days (?days=) and the same length of time before it, so every
 * number can say "up or down". Also: a funnel from sign-up to real use, a busy-days chart, the most popular places and
 * home cities, and email use against the daily cap. Admins only.
 *
 * Speed: the database is asked everything in ONE parallel round (each question is a network trip, so asking them one
 * after another was the slow part), and the finished answer is remembered for 45 seconds, so flipping between periods
 * or reopening the page is instant.
 */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const asked = Number(new URL(req.url).searchParams.get("days"));
  const days = [7, 30, 90].includes(asked) ? asked : 30;
  try {
    return ok(await memo(`admin:analytics:${days}`, 45_000, () => build(days)));
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("analytics", e);
    return fail(500, `server error: ${e instanceof Error ? e.message.slice(0, 300) : "unknown"}`); // admins only, so the page can say what failed
  }
}

async function build(days: number) {
  const db = await getDb();
  const now = Math.floor(Date.now() / 1000);
  const from = now - days * DAY; // this period starts here
  const prev = now - 2 * days * DAY; // the one before it starts here

  const [users, totals, madeRaw, allRaw, makersRaw, email, clickRows, revenue, stepRaw] = await Promise.all([
    db.select({ at: authUsers.createdAt }).from(authUsers).where(gte(authUsers.createdAt, new Date(prev * 1000))),
    // user count, trips saved and people who saved one: one query instead of three
    db.execute(sql`select
      (select count(*) from ${authUsers})::int as total,
      (select count(*) from ${userData} where jsonb_array_length(saved) > 0)::int as saved,
      (select coalesce(sum(jsonb_array_length(saved)), 0) from ${userData})::int as "savedAll",
      (select count(*) from ${affiliateClicks})::int as "clicksAll"`),
    // everything people create, as one stream of (kind, who, when, place, home city)
    db.execute(sql`
      select kind, who, ts as at, dest, home from (
        select 'Shared trip links' as kind, ${sharedTrips.userId} as who, ${sharedTrips.created} as ts, ${sharedTrips.destId} as dest, ${sharedTrips.fromId} as home from ${sharedTrips}
        union all select 'Split sheets', ${splitGroups.owner}, ${splitGroups.created}, null, null from ${splitGroups}
        union all select 'Group polls', ${polls.creator}, ${polls.created}, null, null from ${polls}
        union all select 'Reminders and alerts', ${reminders.userId}, ${reminders.created}, ${reminders.destId}, ${reminders.fromId} from ${reminders}
        union all select 'Bookings saved', ${tripBookings.userId}, ${tripBookings.created}, ${tripBookings.destId}, null from ${tripBookings}
      ) t where ts >= ${prev}`),
    db.execute(sql`
      select kind, count(*)::int as n from (
        select 'Shared trip links' as kind from ${sharedTrips}
        union all select 'Split sheets' from ${splitGroups}
        union all select 'Group polls' from ${polls}
        union all select 'Reminders and alerts' from ${reminders}
        union all select 'Bookings saved' from ${tripBookings}
      ) t group by kind`),
    db.execute(sql`
      select count(distinct who)::int as makers from (
        select ${sharedTrips.userId} as who from ${sharedTrips}
        union all select ${splitGroups.owner} from ${splitGroups}
        union all select ${polls.creator} from ${polls}
        union all select ${reminders.userId} from ${reminders}
        union all select ${tripBookings.userId} from ${tripBookings}
      ) t where who is not null`),
    emailUsage(Math.min(days, 30)),
    // booking-link clicks over both periods (newest first), for the count, the trend, the top places and the log
    db.select({ at: affiliateClicks.at, dest: affiliateClicks.dest, origin: affiliateClicks.origin, price: affiliateClicks.price, mock: affiliateClicks.mock, month: affiliateClicks.month, ref: affiliateClicks.ref }).from(affiliateClicks).where(gte(affiliateClicks.at, prev)).orderBy(desc(affiliateClicks.at)).limit(5000),
    memo("admin:revenue", 300_000, travelpayoutsRevenue), // their API is slower and changes rarely
    // where visits came from and how far each got: one row per source and step
    db.execute(sql`select source, step, count(*)::int as n from ${funnelEvents} where at >= ${from} group by source, step`),
  ]);

  const stepRows = rowsOf<{ source: string; step: string; n: number }>(stepRaw);
  const bySource = new Map<string, { source: string; visit: number; trip: number; fare: number; book: number }>();
  const stepTotals = { visit: 0, trip: 0, fare: 0, book: 0 };
  for (const r of stepRows) {
    if (!(r.step in stepTotals)) continue;
    const e = bySource.get(r.source) ?? { source: r.source, visit: 0, trip: 0, fare: 0, book: 0 };
    e[r.step as keyof typeof stepTotals] += Number(r.n);
    stepTotals[r.step as keyof typeof stepTotals] += Number(r.n);
    bySource.set(r.source, e);
  }
  const sources = [...bySource.values()].sort((a, b) => b.visit - a.visit || b.book - a.book).slice(0, 12);

  const clickDay = new Map<string, number>();
  const clickPlaces = new Map<string, number>();
  const clickRefs = new Map<string, number>();
  let clicksNow = 0, clicksPrev = 0;
  for (const c of clickRows) {
    if (c.at >= from) { clicksNow++; const k = dayKey(new Date(c.at * 1000)); clickDay.set(k, (clickDay.get(k) ?? 0) + 1); clickPlaces.set(c.dest, (clickPlaces.get(c.dest) ?? 0) + 1); const r = c.ref || "(older clicks)"; clickRefs.set(r, (clickRefs.get(r) ?? 0) + 1); } else clicksPrev++;
  }

  // sign-ups per day
  const perDay = new Map<string, number>();
  let signNow = 0, signPrev = 0;
  for (const u of users) {
    if (Math.floor(u.at.getTime() / 1000) >= from) { signNow++; const k = dayKey(u.at); perDay.set(k, (perDay.get(k) ?? 0) + 1); } else signPrev++;
  }

  const made = rowsOf<{ kind: string; who: string | null; at: number; dest: string | null; home: string | null }>(madeRaw);
  const allTime = Object.fromEntries(rowsOf<{ kind: string; n: number }>(allRaw).map((r) => [r.kind, Number(r.n)]));
  const kinds = KINDS.map((k) => ({ kind: k, now: 0, prev: 0, all: allTime[k] ?? 0 }));
  const madeDay = new Map<string, number>();
  const active = new Set<string>();
  const places = new Map<string, number>();
  const homes = new Map<string, number>();
  const weekday = [0, 0, 0, 0, 0, 0, 0];
  for (const m of made) {
    const k = kinds.find((x) => x.kind === m.kind)!;
    if (m.at >= from) {
      k.now++;
      const d = dayKey(new Date(m.at * 1000));
      madeDay.set(d, (madeDay.get(d) ?? 0) + 1);
      weekday[(new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7]++; // Monday first
      if (m.who) active.add(m.who);
      if (m.dest) places.set(m.dest, (places.get(m.dest) ?? 0) + 1);
      if (m.home) homes.set(m.home, (homes.get(m.home) ?? 0) + 1);
    } else k.prev++;
  }
  const series = (map: Map<string, number>) => {
    const out: { day: string; n: number }[] = [];
    for (let i = days - 1; i >= 0; i--) { const k = dayKey(new Date((now - i * DAY) * 1000)); out.push({ day: k, n: map.get(k) ?? 0 }); }
    return out;
  };
  const top = (m: Map<string, number>) => [...m.entries()].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n).slice(0, 8);
  const t = rowsOf<{ total: number; saved: number; savedAll: number; clicksAll: number }>(totals)[0];

  return {
    days,
    users: { total: Number(t.total), now: signNow, prev: signPrev, series: series(perDay) },
    made: { now: kinds.reduce((a, k) => a + k.now, 0), prev: kinds.reduce((a, k) => a + k.prev, 0), series: series(madeDay), kinds },
    active: active.size,
    funnel: { signedUp: Number(t.total), saved: Number(t.saved), made: Number(rowsOf<{ makers: number }>(makersRaw)[0]?.makers ?? 0) },
    savedTrips: Number(t.savedAll),
    weekday,
    places: top(places),
    homes: top(homes),
    email,
    clicks: { now: clicksNow, prev: clicksPrev, all: Number(t.clicksAll), series: series(clickDay), top: top(clickPlaces), sources: top(clickRefs), recent: clickRows.slice(0, 40) },
    revenue,
    funnel2: { totals: stepTotals, sources },
  };
}
