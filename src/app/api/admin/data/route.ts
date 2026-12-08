import { desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, catalogItems, destinations, polls, reminders, sharedTrips, splitGroups, tripBookings, userData, votes } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";
import { forget, memo } from "@/lib/memo";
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
const SECTIONS = ["overview", "users", "polls", "shares", "reminders", "splits"] as const;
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
  if (!(await adminId())) return fail(404, "not found");
  const section = sectionOf(req);
  if (!section) return fail(400, "bad section");
  try {
    const db = await getDb();
    if (section === "overview") {
      const body = await memo("admin:overview", 15_000, async () => {
      // every count in ONE query, and everything else in the same round, so the page costs one wait, not fifteen
      const [countsRaw, lastUsers, lastShares, lastPolls, lastReminders, lastSplits, lastBookings, joined] = await Promise.all([
        db.execute(sql`select
          (select count(*) from ${authUsers})::int as users, (select count(*) from ${polls})::int as polls, (select count(*) from ${votes})::int as votes,
          (select count(*) from ${sharedTrips})::int as shares, (select count(*) from ${reminders})::int as reminders, (select count(*) from ${destinations})::int as dests,
          (select count(*) from ${catalogItems})::int as cat, (select count(*) from ${userData})::int as saved, (select count(*) from ${splitGroups})::int as splits`),
        db.select({ name: authUsers.name, at: authUsers.createdAt }).from(authUsers).orderBy(desc(authUsers.createdAt)).limit(5),
        db.select({ destId: sharedTrips.destId, at: sharedTrips.created }).from(sharedTrips).orderBy(desc(sharedTrips.created)).limit(5),
        db.select({ title: polls.title, at: polls.created }).from(polls).orderBy(desc(polls.created)).limit(5),
        db.select({ kind: reminders.kind, destId: reminders.destId, at: reminders.created }).from(reminders).orderBy(desc(reminders.created)).limit(5),
        db.select({ title: splitGroups.title, at: splitGroups.created }).from(splitGroups).orderBy(desc(splitGroups.created)).limit(5),
        db.select({ destId: tripBookings.destId, at: tripBookings.created }).from(tripBookings).orderBy(desc(tripBookings.created)).limit(5),
        db.select({ at: authUsers.createdAt }).from(authUsers).where(sql`${authUsers.createdAt} > now() - interval '8 weeks'`),
      ]);
      const counts = (Array.isArray(countsRaw) ? countsRaw : (countsRaw as unknown as { rows: unknown[] }).rows)[0] as Record<"users" | "polls" | "votes" | "shares" | "reminders" | "dests" | "cat" | "saved" | "splits", number>;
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
      return { counts: { users: counts.users, polls: counts.polls, votes: counts.votes, shares: counts.shares, reminders: counts.reminders, splits: counts.splits, destinations: counts.dests, catalogItems: counts.cat, syncedAccounts: counts.saved }, signups, activity };
      });
      return ok(body);
    }
    const pg = paging(req);
    if (section === "users") {
      const where = found(pg.like, authUsers.name, authUsers.email);
      const [rows, [c]] = await Promise.all([
        db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, createdAt: authUsers.createdAt }).from(authUsers).where(where).orderBy(desc(authUsers.createdAt)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(authUsers).where(where),
      ]);
      return ok({ rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })), total: Number(c.n), page: pg.page, size: pg.size });
    }
    if (section === "polls") {
      const where = found(pg.like, polls.title, authUsers.name);
      const [rows, [c]] = await Promise.all([
        db.select({ id: polls.id, title: polls.title, created: polls.created, closes: polls.closes, creator: authUsers.name, options: polls.options }).from(polls).leftJoin(authUsers, eq(authUsers.id, polls.creator)).where(where).orderBy(desc(polls.created)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(polls).leftJoin(authUsers, eq(authUsers.id, polls.creator)).where(where),
      ]);
      const ids = rows.map((r) => r.id);
      const v = ids.length ? await db.select({ id: votes.pollId, n: sql<number>`count(*)::int` }).from(votes).where(inArray(votes.pollId, ids)).groupBy(votes.pollId) : [];
      const n = new Map(v.map((x) => [x.id, Number(x.n)]));
      return ok({ rows: rows.map((r) => ({ id: r.id, title: r.title, created: r.created, closes: r.closes, creator: r.creator, trips: r.options.length, votes: n.get(r.id) ?? 0 })), total: Number(c.n), page: pg.page, size: pg.size });
    }
    if (section === "shares") {
      const where = found(pg.like, sharedTrips.destId, sharedTrips.fromId, authUsers.email);
      const [rows, [c]] = await Promise.all([
        db.select({ id: sharedTrips.id, destId: sharedTrips.destId, fromId: sharedTrips.fromId, days: sharedTrips.days, created: sharedTrips.created, email: authUsers.email }).from(sharedTrips).leftJoin(authUsers, eq(authUsers.id, sharedTrips.userId)).where(where).orderBy(desc(sharedTrips.created)).limit(pg.size).offset(pg.offset),
        db.select({ n: sql<number>`count(*)::int` }).from(sharedTrips).leftJoin(authUsers, eq(authUsers.id, sharedTrips.userId)).where(where),
      ]);
      return ok({ rows, total: Number(c.n), page: pg.page, size: pg.size });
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
      db.select({ id: reminders.id, kind: reminders.kind, destId: reminders.destId, fromId: reminders.fromId, startDate: reminders.startDate, days: reminders.days, month: reminders.month, threshold: reminders.threshold, created: reminders.created, email: authUsers.email }).from(reminders).leftJoin(authUsers, eq(authUsers.id, reminders.userId)).where(where).orderBy(desc(reminders.created)).limit(pg.size).offset(pg.offset),
      db.select({ n: sql<number>`count(*)::int` }).from(reminders).leftJoin(authUsers, eq(authUsers.id, reminders.userId)).where(where),
    ]);
    return ok({ rows, total: Number(c.n), page: pg.page, size: pg.size });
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
      await db.delete(sharedTrips).where(eq(sharedTrips.userId, id));
      await db.delete(reminders).where(eq(reminders.userId, id));
      await db.delete(userData).where(eq(userData.userId, id));
      await db.update(polls).set({ creator: null }).where(eq(polls.creator, id));
      await db.update(votes).set({ userId: null }).where(eq(votes.userId, id));
      await db.delete(authUsers).where(eq(authUsers.id, id)); // accounts and sessions go with it
    } else if (section === "polls") {
      await db.delete(votes).where(eq(votes.pollId, id));
      await db.delete(polls).where(eq(polls.id, id));
    } else if (section === "splits") {
      await db.delete(splitGroups).where(eq(splitGroups.id, id));
    } else if (section === "shares") {
      await db.delete(sharedTrips).where(eq(sharedTrips.id, id));
    } else {
      await db.delete(reminders).where(eq(reminders.id, id));
    }
    return ok({ deleted: id });
  } catch (e) { return failDb(e); }
}