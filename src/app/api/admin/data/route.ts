import { desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { authAccounts, authUsers, catalogItems, destinations, fareTips, polls, reminders, sharedTrips, splitGroups, staff, tripBookings, tripHubs, userData, votes } from "@/db/schema";
import { isAdminEmail } from "@/lib/admin-emails";
import { roleOfEmail } from "@/lib/staff-roles";
import { adminId, ownerId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { allow } from "@/lib/rate-limit";
import { fail, ok } from "@/lib/http";
import { eraseJourneys } from "@/lib/journey-store";
import { forget, memo } from "@/lib/memo";
import { tally } from "@/lib/hub";
import { SPLIT_ID, balances, owedBy, parseData, settlePlan, summarize } from "@/lib/split";

export const dynamic = "force-dynamic";
const MAX_EXPORT = 5000;

/** ?page=2&size=25&q=text (and export=1 for the whole filtered list, up to 5000 rows). Search is done by the database. */
function paging(req: Request) {
  const u = new URL(req.url).searchParams;
  const exporting = u.get("export") === "1";
  const size = exporting ? MAX_EXPORT : Math.min(100, Math.max(10, Number(u.get("size")) || 25));
  const page = exporting ? 1 : Math.min(10_000, Math.max(1, Math.floor(Number(u.get("page"))) || 1));
  const q = (u.get("q") ?? "").trim().slice(0, 60);
  const like = q ? `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  return { size, page, offset: (page - 1) * size, like };
}
const found = (like: string | null, ...cols: Parameters<typeof ilike>[0][]): SQL | undefined => (like ? or(...cols.map((c) => ilike(c, like))) : undefined);
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const SECTIONS = ["overview", "users", "polls", "shares", "reminders", "splits", "hubs"] as const;
type Section = (typeof SECTIONS)[number];
const sectionOf = (req: Request): Section | null => {
  const s = new URL(req.url).searchParams.get("section") ?? "overview";
  return (SECTIONS as readonly string[]).includes(s) ? (s as Section) : null;
};
const count = async (db: Awaited<ReturnType<typeof getDb>>, table: Parameters<ReturnType<typeof db.select>["from"]>[0]) => {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(table);
  return Number(n);
};

/** What the dashboard shows: counts, or a list of rows for one section. Admins only; everyone else sees "not found". */
export async function GET(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  const section = sectionOf(req);
  if (!section) return fail(400, "bad section");
  // personal data leaves in bulk only on purpose: lists and exports are limited per admin, and exports are written to the audit log
  if (section !== "overview" && !(await allow("admindata", me, 600))) return fail(429, "too many requests, try again later");
  if (section !== "overview" && new URL(req.url).searchParams.get("export") === "1") {
    if (!(await allow("adminexport", me, 20))) return fail(429, "too many exports, try again later");
    const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 60);
    await audit(await actorEmail(), "Exported a list", `${section}${q ? ` matching "${q}"` : ""}`);
  }
  try {
    const db = await getDb();
    if (section === "overview") {
      const body = await memo("admin:overview", 15_000, async () => {
      // every count in ONE query, and everything else in the same round, so the page costs one wait, not fifteen
      const [countsRaw, lastUsers, lastShares, lastPolls, lastReminders, lastSplits, lastBookings, joined] = await Promise.all([
        db.execute(sql`select
          (select count(*) from ${authUsers})::int as users, (select count(*) from ${polls})::int as polls, (select count(*) from ${votes})::int as votes,
          (select count(*) from ${sharedTrips})::int as shares, (select count(*) from ${reminders})::int as reminders, (select count(*) from ${destinations})::int as dests,
          (select count(*) from ${catalogItems})::int as cat, (select count(*) from ${userData})::int as saved, (select count(*) from ${splitGroups})::int as splits, (select count(*) from ${tripHubs})::int as hubs`),
        db.select({ name: authUsers.name, at: authUsers.createdAt }).from(authUsers).orderBy(desc(authUsers.createdAt)).limit(5),
        db.select({ destId: sharedTrips.destId, at: sharedTrips.created }).from(sharedTrips).orderBy(desc(sharedTrips.created)).limit(5),
        db.select({ title: polls.title, at: polls.created }).from(polls).orderBy(desc(polls.created)).limit(5),
        db.select({ kind: reminders.kind, destId: reminders.destId, at: reminders.created }).from(reminders).orderBy(desc(reminders.created)).limit(5),
        db.select({ title: splitGroups.title, at: splitGroups.created }).from(splitGroups).orderBy(desc(splitGroups.created)).limit(5),
        db.select({ destId: tripBookings.destId, at: tripBookings.created }).from(tripBookings).orderBy(desc(tripBookings.created)).limit(5),
        db.select({ at: authUsers.createdAt }).from(authUsers).where(sql`${authUsers.createdAt} > now() - interval '8 weeks'`),
      ]);
      const counts = (Array.isArray(countsRaw) ? countsRaw : (countsRaw as unknown as { rows: unknown[] }).rows)[0] as Record<"hubs" | "users" | "polls" | "votes" | "shares" | "reminders" | "dests" | "cat" | "saved" | "splits", number>;
      const week = 7 * 86400_000, nowMs = Date.now();
      const signups = Array<number>(8).fill(0);
      for (const j of joined) { const i = 7 - Math.floor((nowMs - j.at.getTime()) / week); if (i >= 0 && i < 8) signups[i]++; }
      const activity = [
        ...lastUsers.map((x) => ({ type: "user", text: `${x.name || "Someone"} signed up`, at: x.at.getTime() })),
        ...lastShares.map((x) => ({ type: "share", text: `A ${x.destId} trip was shared`, at: x.at * 1000 })),
        ...lastPolls.map((x) => ({ type: "poll", text: `Poll created: ${x.title}`, at: x.at * 1000 })),
        ...lastReminders.map((x) => ({ type: "reminder", text: `${x.kind === "fare" ? "Fare alert" : "Trip reminder"} set for ${x.destId}`, at: x.at * 1000 })),
        ...lastSplits.map((x) => ({ type: "split", text: `Split sheet started: ${x.title}`, at: x.at * 1000 })),
        ...lastBookings.map((x) => ({ type: "booking", text: `A booking was saved for ${x.destId}`, at: x.at * 1000 })),
      ].sort((a, b) => b.at - a.at).slice(0, 15);
      return { counts: { users: counts.users, polls: counts.polls, votes: counts.votes, shares: counts.shares, reminders: counts.reminders, splits: counts.splits, hubs: counts.hubs, destinations: counts.dests, catalogItems: counts.cat, syncedAccounts: counts.saved }, signups, activity };
      });
      return ok(body);
    }
    const pg = paging(req);
    if (section === "users") {
      const one = (new URL(req.url).searchParams.get("id") ?? "").slice(0, 80);
      if (one) {
        // everything about one person: what they made and how they signed in
        const [u] = await db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, image: authUsers.image, createdAt: authUsers.createdAt }).from(authUsers).where(eq(authUsers.id, one)).limit(1);
        if (!u) return fail(404, "user not found");
        // looking at one person is logged (once per admin and person every 10 minutes) and limited, so it cannot be used to read everyone
        if (!(await allow("adminuser", me, 60))) return fail(429, "too many lookups, try again later");
        if (await allow(`userview:${one}`, me, 1, 600)) await audit(await actorEmail(), "Viewed a user's details", u.email ?? u.id);
        const em = (u.email ?? "").toLowerCase();
        const [accts, [ud], rem, shares, myPolls, splits, hubs, [tip], [bk], [st]] = await Promise.all([
          db.select({ provider: authAccounts.provider }).from(authAccounts).where(eq(authAccounts.userId, one)),
          db.select({ saved: userData.saved, edits: userData.edits, updated: userData.updated }).from(userData).where(eq(userData.userId, one)).limit(1),
          db.select({ kind: reminders.kind, destId: reminders.destId, fromId: reminders.fromId, month: reminders.month, threshold: reminders.threshold, startDate: reminders.startDate }).from(reminders).where(eq(reminders.userId, one)).orderBy(desc(reminders.created)).limit(20),
          db.select({ id: sharedTrips.id, destId: sharedTrips.destId, fromId: sharedTrips.fromId, days: sharedTrips.days, created: sharedTrips.created }).from(sharedTrips).where(eq(sharedTrips.userId, one)).orderBy(desc(sharedTrips.created)).limit(20),
          db.select({ id: polls.id, title: polls.title, created: polls.created }).from(polls).where(eq(polls.creator, one)).orderBy(desc(polls.created)).limit(20),
          db.select({ id: splitGroups.id, title: splitGroups.title, updated: splitGroups.updated }).from(splitGroups).where(eq(splitGroups.owner, one)).orderBy(desc(splitGroups.updated)).limit(20),
          db.select({ id: tripHubs.id, title: tripHubs.title, data: tripHubs.data, updated: tripHubs.updated }).from(tripHubs).where(eq(tripHubs.owner, one)).orderBy(desc(tripHubs.updated)).limit(20),
          db.select({ fromId: fareTips.fromId }).from(fareTips).where(eq(fareTips.userId, one)).limit(1),
          db.select({ n: sql<number>`count(*)::int` }).from(tripBookings).where(eq(tripBookings.userId, one)),
          db.select({ email: staff.email }).from(staff).where(eq(staff.email, em)).limit(1),
        ]);
        void st;
        return ok({
          id: u.id, name: u.name, email: u.email, image: u.image, createdAt: u.createdAt.toISOString(),
          role: (await roleOfEmail(em)) ?? (st ? "editor" : null), owner: isAdminEmail(em), viewerIsOwner: !!(await ownerId()),
          providers: [...new Set(accts.map((a) => a.provider))],
          saved: (ud?.saved ?? []).slice(0, 30).map((s) => ({ id: s.id, from: s.from, days: s.days, savedAt: s.savedAt ?? null })), savedTotal: (ud?.saved ?? []).length,
          editedPlans: Object.keys(ud?.edits ?? {}).length, lastSync: ud?.updated ?? null,
          reminders: rem, shares, polls: myPolls, splits,
          hubs: hubs.map((h) => ({ id: h.id, title: h.title, voters: Object.keys(h.data.votes).length, updated: h.updated })),
          tipsFrom: tip?.fromId ?? null, bookings: Number(bk?.n ?? 0),
        });
      }
      const where = found(pg.like, authUsers.name, authUsers.email);
      const [rows, [c]] = await Promise.all([
        db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, image: authUsers.image, createdAt: authUsers.createdAt }).from(authUsers).where(where).orderBy(desc(authUsers.createdAt)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(authUsers).where(where),
      ]);
      // what each person on this page has made, in one query, plus who is on the team
      const ids = rows.map((r) => r.id);
      const [cnt, team] = await Promise.all([
        ids.length ? db.execute(sql`select u.id as id,
            (select coalesce(jsonb_array_length(saved), 0) from user_data where user_id = u.id)::int as saved,
            (select count(*) from reminders where user_id = u.id)::int as reminders,
            (select count(*) from shared_trips where user_id = u.id)::int as shares,
            (select count(*) from polls where creator = u.id)::int as polls,
            (select count(*) from split_groups where owner = u.id)::int as splits,
            (select count(*) from trip_hubs where owner = u.id)::int as hubs,
            (select count(*) from fare_tips where user_id = u.id)::int as tips
          from "user" u where u.id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`) : Promise.resolve([]),
        db.select({ email: staff.email, role: staff.role }).from(staff),
      ]);
      const list = (Array.isArray(cnt) ? cnt : ((cnt as unknown as { rows: unknown[] }).rows ?? [])) as { id: string; saved: number; reminders: number; shares: number; polls: number; splits: number; hubs: number; tips: number }[];
      const by = new Map(list.map((x) => [x.id, x]));
      const staffRole = new Map(team.map((t) => [t.email, t.role]));
      return ok({
        rows: rows.map((r) => {
          const n = by.get(r.id);
          const email = (r.email ?? "").toLowerCase();
          return { ...r, createdAt: r.createdAt.toISOString(), role: isAdminEmail(email) || staffRole.get(email) === "admin" ? "admin" : staffRole.has(email) ? "editor" : null, saved: n?.saved ?? 0, reminders: n?.reminders ?? 0, shares: n?.shares ?? 0, polls: n?.polls ?? 0, splits: n?.splits ?? 0, hubs: n?.hubs ?? 0, tips: n?.tips ?? 0 };
        }),
        total: Number(c.n), page: pg.page, size: pg.size,
      });
    }
    if (section === "polls") {
      const one = (new URL(req.url).searchParams.get("id") ?? "").slice(0, 16);
      if (one) {
        const [p] = await db.select({ id: polls.id, title: polls.title, options: polls.options, multiple: polls.multiple, created: polls.created, closes: polls.closes, creator: authUsers.name, email: authUsers.email }).from(polls).leftJoin(authUsers, eq(authUsers.id, polls.creator)).where(eq(polls.id, one)).limit(1);
        if (!p) return fail(404, "poll not found");
        const vs = await db.select({ name: votes.name, picks: votes.picks, updated: votes.updated }).from(votes).where(eq(votes.pollId, one)).orderBy(votes.seq).limit(500);
        return ok({ id: p.id, title: p.title, multiple: p.multiple, created: p.created, closes: p.closes, creator: p.creator ?? "Guest",
          options: p.options.map((o) => ({ id: o.id, from: o.from, days: o.days, votes: vs.filter((v) => v.picks.includes(o.id)).length })),
          voters: vs.map((v) => ({ name: v.name || "No name", picks: v.picks, updated: v.updated })) });
      }
      const where = found(pg.like, polls.title, authUsers.name);
      const [rows, [c]] = await Promise.all([
        db.select({ id: polls.id, title: polls.title, created: polls.created, closes: polls.closes, creator: authUsers.name, options: polls.options, multiple: polls.multiple }).from(polls).leftJoin(authUsers, eq(authUsers.id, polls.creator)).where(where).orderBy(desc(polls.created)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(polls).leftJoin(authUsers, eq(authUsers.id, polls.creator)).where(where),
      ]);
      const ids = rows.map((r) => r.id);
      const v = ids.length ? await db.select({ id: votes.pollId, n: sql<number>`count(*)::int` }).from(votes).where(inArray(votes.pollId, ids)).groupBy(votes.pollId) : [];
      const n = new Map(v.map((x) => [x.id, Number(x.n)]));
      return ok({ rows: rows.map((r) => ({ id: r.id, title: r.title, created: r.created, closes: r.closes, creator: r.creator, trips: r.options.length, multiple: r.multiple, votes: n.get(r.id) ?? 0 })), total: Number(c.n), page: pg.page, size: pg.size });
    }
    if (section === "shares") {
      const where = found(pg.like, sharedTrips.destId, sharedTrips.fromId, authUsers.email);
      const [rows, [c]] = await Promise.all([
        db.select({ id: sharedTrips.id, destId: sharedTrips.destId, fromId: sharedTrips.fromId, days: sharedTrips.days, travelers: sharedTrips.travelers, stay: sharedTrips.stay, month: sharedTrips.month, created: sharedTrips.created, email: authUsers.email }).from(sharedTrips).leftJoin(authUsers, eq(authUsers.id, sharedTrips.userId)).where(where).orderBy(desc(sharedTrips.created)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(sharedTrips).leftJoin(authUsers, eq(authUsers.id, sharedTrips.userId)).where(where),
      ]);
      return ok({ rows, total: Number(c.n), page: pg.page, size: pg.size });
    }
    if (section === "hubs") {
      const one = (new URL(req.url).searchParams.get("id") ?? "").slice(0, 16);
      if (one) {
        const [h] = await db.select({ id: tripHubs.id, title: tripHubs.title, data: tripHubs.data, created: tripHubs.created, updated: tripHubs.updated, email: authUsers.email, name: authUsers.name }).from(tripHubs).leftJoin(authUsers, eq(authUsers.id, tripHubs.owner)).where(eq(tripHubs.id, one)).limit(1);
        if (!h) return fail(404, "trip not found");
        const d = h.data;
        return ok({
          id: h.id, title: h.title, organiser: h.email ?? "Deleted user", organiserName: h.name, from: d.from, mode: d.mode ?? "multi", created: h.created, updated: h.updated,
          locked: d.locked, packId: d.packId ?? null, splitId: d.splitId ?? null,
          dests: tally(d, "dests"),
          dates: tally(d, "dates").map((t) => ({ ...t, ...d.dates.find((x) => x.id === t.id)! })),
          people: Object.values(d.votes).sort((a, b) => a.at - b.at).map((v) => ({ name: v.name || "No name", dests: v.dests, dates: v.dates, from: v.from ?? null, budget: v.budget ?? null, at: v.at })),
        });
      }
      const where = found(pg.like, tripHubs.title, tripHubs.id, authUsers.email, authUsers.name);
      const [rows, [c]] = await Promise.all([
        db.select({ id: tripHubs.id, title: tripHubs.title, data: tripHubs.data, created: tripHubs.created, updated: tripHubs.updated, email: authUsers.email }).from(tripHubs).leftJoin(authUsers, eq(authUsers.id, tripHubs.owner)).where(where).orderBy(desc(tripHubs.updated)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(tripHubs).leftJoin(authUsers, eq(authUsers.id, tripHubs.owner)).where(where),
      ]);
      return ok({
        total: Number(c.n), page: pg.page, size: pg.size,
        rows: rows.map((r) => {
          const d = r.data;
          const date = d.dates.find((x) => x.id === d.locked.date);
          return { id: r.id, title: r.title, email: r.email ?? "Deleted user", from: d.from, mode: d.mode ?? "multi", options: d.dests.length, dateOptions: d.dates.length, place: d.locked.dest ?? null, start: date?.start ?? null, end: date?.end ?? null, voters: Object.keys(d.votes).length, withCity: Object.values(d.votes).filter((v) => v.from).length, pack: !!d.packId, split: !!d.splitId, created: r.created, updated: r.updated };
        }),
      });
    }
    if (section === "splits") {
      const one = new URL(req.url).searchParams.get("id");
      const cols = { id: splitGroups.id, title: splitGroups.title, created: splitGroups.created, updated: splitGroups.updated, data: splitGroups.data, email: authUsers.email, owner: authUsers.name, ownerId: splitGroups.owner };
      const q = db.select(cols).from(splitGroups).leftJoin(authUsers, eq(authUsers.id, splitGroups.owner));
      if (one) {
        // everything about one sheet: people, every expense and payment, who owes whom
        if (!SPLIT_ID.test(one)) return fail(400, "bad request");
        const [r] = await q.where(eq(splitGroups.id, one)).limit(1);
        if (!r) return fail(404, "not found");
        const d = parseData(r.data);
        const name = new Map(d.members.map((m) => [m.id, m.name]));
        const who = (id: string) => name.get(id) ?? "Removed person";
        const bal = balances(d);
        const sum = summarize(d, null);
        const accountIds = [...new Set(d.members.flatMap((m) => [m.user, m.invited]).filter((x): x is string => !!x))];
        const accounts = accountIds.length ? await db.select({ id: authUsers.id, email: authUsers.email }).from(authUsers).where(inArray(authUsers.id, accountIds)) : [];
        const emailOf = new Map(accounts.map((a) => [a.id, a.email]));
        return ok({
          id: r.id, title: r.title, created: r.created, updated: r.updated, rev: d.rev, owner: r.email || r.owner || "Deleted user",
          total: sum.total / 100,
          byCategory: sum.byCategory.map((c) => ({ category: c.category, amount: c.amount / 100 })),
          members: d.members.map((m) => {
            const b = bal.find((x) => x.id === m.id);
            return {
              name: m.name, joined: !!m.user, owner: !!m.user && m.user === r.ownerId,
              email: (m.user && emailOf.get(m.user)) || null,
              invited: !m.user && m.invited ? emailOf.get(m.invited) || "an account" : null, // invited by name, has not opened the link yet
              paid: (b?.paid ?? 0) / 100, owed: (b?.owed ?? 0) / 100, net: (b?.net ?? 0) / 100,
            };
          }),
          expenses: [...d.expenses].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created)).map((e) => {
            const owes = owedBy(e);
            return {
              id: e.id, title: e.title, date: e.date, category: e.category, amount: e.amount / 100, mode: e.mode, by: e.by, note: e.note, created: e.created,
              paidBy: e.paidBy.map((p) => ({ name: who(p.member), amount: p.amount / 100 })),
              // value is what was typed for this person: rupees (exact), a percentage, or a share count; none for an equal split
              split: e.split.map((s) => ({ name: who(s.member), value: e.mode === "exact" ? s.value / 100 : e.mode === "percent" ? s.value / 100 : e.mode === "shares" ? s.value : null, owes: (owes[s.member] ?? 0) / 100 })),
            };
          }),
          settlements: [...d.settlements].sort((a, b) => (a.date < b.date ? 1 : -1)).map((s) => ({ id: s.id, date: s.date, from: who(s.from), to: who(s.to), amount: s.amount / 100, by: s.by, created: s.created })),
          toSettle: settlePlan(bal).map((t) => ({ from: who(t.from), to: who(t.to), amount: t.amount / 100 })),
        });
      }
      const where = found(pg.like, splitGroups.title, splitGroups.id, authUsers.email, authUsers.name);
      const [rows, [cnt]] = await Promise.all([
        q.where(where).orderBy(desc(splitGroups.updated)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(splitGroups).leftJoin(authUsers, eq(authUsers.id, splitGroups.owner)).where(where),
      ]);
      return ok({
        total: Number(cnt.n), page: pg.page, size: pg.size,
        rows: rows.map((r) => {
          const d = parseData(r.data);
          const s = summarize(d, null);
          const owing = balances(d).reduce((t, b) => t + Math.max(0, b.net), 0);
          const last = d.expenses.reduce((m, e) => (e.date > m ? e.date : m), "");
          return {
            id: r.id, title: r.title, created: r.created, updated: r.updated, email: r.email || r.owner,
            members: d.members.length, joined: d.members.filter((m) => m.user).length,
            expenses: d.expenses.length, settlements: d.settlements.length,
            total: s.total / 100, topCategory: s.byCategory[0]?.category ?? "", lastExpense: last, unsettled: owing / 100,
          };
        }),
      });
    }
    const where = found(pg.like, reminders.destId, reminders.fromId, authUsers.email);
    const [rows, [c]] = await Promise.all([
      db.select({ id: reminders.id, kind: reminders.kind, destId: reminders.destId, fromId: reminders.fromId, startDate: reminders.startDate, days: reminders.days, month: reminders.month, threshold: reminders.threshold, created: reminders.created, sent: reminders.sent, email: authUsers.email }).from(reminders).leftJoin(authUsers, eq(authUsers.id, reminders.userId)).where(where).orderBy(desc(reminders.created)).limit(pg.size).offset(pg.offset),
      db.select({ n: sql<number>`count(*)::int` }).from(reminders).leftJoin(authUsers, eq(authUsers.id, reminders.userId)).where(where),
    ]);
    return ok({ rows: rows.map(({ sent, ...r }) => ({ ...r, emails: Object.keys(sent ?? {}).length, lastEmail: Object.values(sent ?? {}).sort().pop() ?? null })), total: Number(c.n), page: pg.page, size: pg.size });
  } catch (e) { return failDb(e); }
}

/** ?section=users|polls|shares|reminders&id=... removes one row. Deleting a person also removes what they own. */
export async function DELETE(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  const section = sectionOf(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!section || section === "overview" || !id || id.length > 64) return fail(400, "bad request");
  forget("admin:"); // the remembered counts would still include what is about to be deleted
  try {
    const db = await getDb();
    if (section === "users") {
      if (id === me) return fail(400, "you cannot delete your own account here");
      const [gone] = await db.select({ email: authUsers.email }).from(authUsers).where(eq(authUsers.id, id)).limit(1);
      // owners can never be deleted here, and only an owner can delete an admin
      if (isAdminEmail(gone?.email)) return fail(403, "Owners can't be deleted from the dashboard");
      if ((await roleOfEmail(gone?.email)) === "admin" && !(await ownerId())) return fail(403, "Only an owner can delete an admin");
      await audit(await actorEmail(), "Deleted a user", `${gone?.email ?? id} and everything they own`);
      await eraseJourneys(id);
      await db.delete(tripHubs).where(eq(tripHubs.owner, id));
      await db.delete(fareTips).where(eq(fareTips.userId, id));
      await db.delete(tripBookings).where(eq(tripBookings.userId, id));
      await db.delete(sharedTrips).where(eq(sharedTrips.userId, id));
      await db.delete(reminders).where(eq(reminders.userId, id));
      await db.delete(userData).where(eq(userData.userId, id));
      await db.update(polls).set({ creator: null }).where(eq(polls.creator, id));
      await db.update(votes).set({ userId: null }).where(eq(votes.userId, id));
      await db.delete(authUsers).where(eq(authUsers.id, id)); // accounts and sessions go with it
    } else if (section === "polls") {
      await audit(await actorEmail(), "Deleted a poll", id);
      await db.delete(votes).where(eq(votes.pollId, id));
      await db.delete(polls).where(eq(polls.id, id));
    } else if (section === "hubs") {
      await audit(await actorEmail(), "Deleted a group trip", id);
      await db.delete(tripHubs).where(eq(tripHubs.id, id));
    } else if (section === "splits") {
      await audit(await actorEmail(), "Deleted a split sheet", id);
      await db.delete(splitGroups).where(eq(splitGroups.id, id));
    } else if (section === "shares") {
      await audit(await actorEmail(), "Deleted a shared link", id);
      await db.delete(sharedTrips).where(eq(sharedTrips.id, id));
    } else {
      await audit(await actorEmail(), "Deleted a reminder", id);
      await db.delete(reminders).where(eq(reminders.id, id));
    }
    return ok({ deleted: id });
  } catch (e) { return failDb(e); }
}