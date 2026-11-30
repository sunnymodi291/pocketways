import { desc, eq, inArray, sql } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, catalogItems, destinations, polls, reminders, sharedTrips, userData, votes } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const LIMIT = 500;
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const SECTIONS = ["overview", "users", "polls", "shares", "reminders"] as const;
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
      const [users, pollsN, votesN, shares, rem, dests, cat, saved] = await Promise.all([
        count(db, authUsers), count(db, polls), count(db, votes), count(db, sharedTrips), count(db, reminders), count(db, destinations), count(db, catalogItems), count(db, userData),
      ]);
      // latest things people did, and sign-ups per week for the last 8 weeks
      const [lastUsers, lastShares, lastPolls, lastReminders, joined] = await Promise.all([
        db.select({ name: authUsers.name, at: authUsers.createdAt }).from(authUsers).orderBy(desc(authUsers.createdAt)).limit(5),
        db.select({ destId: sharedTrips.destId, at: sharedTrips.created }).from(sharedTrips).orderBy(desc(sharedTrips.created)).limit(5),
        db.select({ title: polls.title, at: polls.created }).from(polls).orderBy(desc(polls.created)).limit(5),
        db.select({ kind: reminders.kind, destId: reminders.destId, at: reminders.created }).from(reminders).orderBy(desc(reminders.created)).limit(5),
        db.select({ at: authUsers.createdAt }).from(authUsers).where(sql`${authUsers.createdAt} > now() - interval '8 weeks'`),
      ]);
      const week = 7 * 86400_000, nowMs = Date.now();
      const signups = Array<number>(8).fill(0);
      for (const j of joined) { const i = 7 - Math.floor((nowMs - j.at.getTime()) / week); if (i >= 0 && i < 8) signups[i]++; }
      const activity = [
        ...lastUsers.map((x) => ({ type: "user", text: `${x.name || "Someone"} signed up`, at: x.at.getTime() })),
        ...lastShares.map((x) => ({ type: "share", text: `A ${x.destId} trip was shared`, at: x.at * 1000 })),
        ...lastPolls.map((x) => ({ type: "poll", text: `Poll created: ${x.title}`, at: x.at * 1000 })),
        ...lastReminders.map((x) => ({ type: "reminder", text: `${x.kind === "fare" ? "Fare alert" : "Trip reminder"} set for ${x.destId}`, at: x.at * 1000 })),
      ].sort((a, b) => b.at - a.at).slice(0, 8);
      return ok({ counts: { users, polls: pollsN, votes: votesN, shares, reminders: rem, destinations: dests, catalogItems: cat, syncedAccounts: saved }, signups, activity });
    }
    if (section === "users") {
      const rows = await db.select({ id: authUsers.id, name: authUsers.name, email: authUsers.email, createdAt: authUsers.createdAt }).from(authUsers).orderBy(desc(authUsers.createdAt)).limit(LIMIT);
      return ok({ rows: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) });
    }
    if (section === "polls") {
      const rows = await db.select({ id: polls.id, title: polls.title, created: polls.created, closes: polls.closes, creator: authUsers.name, options: polls.options }).from(polls).leftJoin(authUsers, eq(authUsers.id, polls.creator)).orderBy(desc(polls.created)).limit(LIMIT);
      const ids = rows.map((r) => r.id);
      const v = ids.length ? await db.select({ id: votes.pollId, n: sql<number>`count(*)::int` }).from(votes).where(inArray(votes.pollId, ids)).groupBy(votes.pollId) : [];
      const n = new Map(v.map((x) => [x.id, Number(x.n)]));
      return ok({ rows: rows.map((r) => ({ id: r.id, title: r.title, created: r.created, closes: r.closes, creator: r.creator, trips: r.options.length, votes: n.get(r.id) ?? 0 })) });
    }
    if (section === "shares") {
      const rows = await db.select({ id: sharedTrips.id, destId: sharedTrips.destId, fromId: sharedTrips.fromId, days: sharedTrips.days, created: sharedTrips.created, email: authUsers.email }).from(sharedTrips).leftJoin(authUsers, eq(authUsers.id, sharedTrips.userId)).orderBy(desc(sharedTrips.created)).limit(LIMIT);
      return ok({ rows });
    }
    const rows = await db.select({ id: reminders.id, kind: reminders.kind, destId: reminders.destId, fromId: reminders.fromId, startDate: reminders.startDate, days: reminders.days, month: reminders.month, threshold: reminders.threshold, created: reminders.created, email: authUsers.email }).from(reminders).leftJoin(authUsers, eq(authUsers.id, reminders.userId)).orderBy(desc(reminders.created)).limit(LIMIT);
    return ok({ rows });
  } catch (e) { return failDb(e); }
}

/** ?section=users|polls|shares|reminders&id=... removes one row. Deleting a person also removes what they own. */
export async function DELETE(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  const section = sectionOf(req);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!section || section === "overview" || !id || id.length > 64) return fail(400, "bad request");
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
    } else if (section === "shares") {
      await db.delete(sharedTrips).where(eq(sharedTrips.id, id));
    } else {
      await db.delete(reminders).where(eq(reminders.id, id));
    }
    return ok({ deleted: id });
  } catch (e) { return failDb(e); }
}