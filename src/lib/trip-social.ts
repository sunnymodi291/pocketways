import { and, asc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db";
import { authUsers, sharedTrips, tripComments, tripReactions } from "@/db/schema";
import { ApiError } from "@/lib/poll";
import { SITE, layout, sendEmail } from "./email";
import { limit } from "./settings";
import { EMAIL_WINDOW, EMOJIS, firstName, overRateLimit, shouldEmailOwner, validateComment, type SocialComment, type SocialData } from "./trip-social-shared";

export * from "./trip-social-shared";

const MAX_LOADED = 300; // cap on what one page load returns
const now = () => Math.floor(Date.now() / 1000);

/** The shared trip, or 404. Only what the social features need. */
async function tripOf(id: string) {
  if (!/^[a-f0-9]{8}$/.test(id)) throw new ApiError(404, "trip not found");
  const db = await getDb();
  const [t] = await db.select({ userId: sharedTrips.userId, days: sharedTrips.days, destId: sharedTrips.destId }).from(sharedTrips).where(eq(sharedTrips.id, id));
  if (!t) throw new ApiError(404, "trip not found");
  return { db, trip: t };
}

type Row = typeof tripComments.$inferSelect;
const view = (r: Row, userId: string | null): SocialComment => ({ id: r.id, name: r.name, body: r.body, kind: r.kind, day: r.day, status: r.status, created: r.created, mine: !!userId && r.userId === userId });

const totals = (emojis: string[]) => {
  const t: Record<string, number> = Object.fromEntries(EMOJIS.map((e) => [e, 0]));
  for (const e of emojis) if (e in t) t[e] += 1;
  return t;
};

/** Everything the page shows, for anyone (userId null when signed out). */
export async function loadSocial(id: string, userId: string | null): Promise<SocialData> {
  const { db, trip } = await tripOf(id);
  const [rows, reacts] = await Promise.all([
    db.select().from(tripComments).where(eq(tripComments.tripId, id)).orderBy(asc(tripComments.created), asc(tripComments.id)).limit(MAX_LOADED),
    db.select().from(tripReactions).where(eq(tripReactions.tripId, id)),
  ]);
  return {
    comments: rows.map((r) => view(r, userId)),
    reactions: totals(reacts.map((r) => r.emoji)),
    myReactions: userId ? reacts.filter((r) => r.userId === userId && (EMOJIS as readonly string[]).includes(r.emoji)).map((r) => r.emoji) : [],
    signedIn: !!userId,
    owner: !!userId && trip.userId === userId,
    openSuggestions: rows.filter((r) => r.kind === "suggestion" && r.status === "open").length,
  };
}

/** Adds a comment or suggestion. The owner is emailed (after the response) for the first note by others in an hour. */
export async function addComment(id: string, body: unknown, who: { id: string; name: string | null }) {
  const { db, trip } = await tripOf(id);
  const v = validateComment(body, trip.days);
  if (!v.ok) throw new ApiError(400, v.error);
  const t = now();
  // the two counts and the limit do not depend on each other, so they are asked together (one wait, not three)
  const [[{ n: mine }], [{ n: others }], perHour] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(tripComments).where(and(eq(tripComments.userId, who.id), gt(tripComments.created, t - 3600))),
    // counted before the insert, so "nobody else wrote in the last hour" is judged without this note
    db.select({ n: sql<number>`count(*)::int` }).from(tripComments).where(and(eq(tripComments.tripId, id), ne(tripComments.userId, trip.userId), gt(tripComments.created, t - EMAIL_WINDOW))),
    limit("commentsPerHour"),
  ]);
  if (overRateLimit(Number(mine), perHour)) throw new ApiError(429, "you are posting a lot, try again in a little while");
  const [row] = await db.insert(tripComments).values({ tripId: id, userId: who.id, name: firstName(who.name), ...v.value, created: t }).returning();
  if (shouldEmailOwner(who.id, trip.userId, Number(others))) after(() => mailOwner(trip.userId, id, trip.destId, row));
  return view(row, who.id);
}

/** Never throws: a failed email must not undo a posted comment. */
async function mailOwner(ownerId: string, tripId: string, destId: string, c: Row) {
  try {
    const db = await getDb();
    const [o] = await db.select({ email: authUsers.email, name: authUsers.name }).from(authUsers).where(eq(authUsers.id, ownerId));
    if (!o?.email) return;
    const what = c.kind === "suggestion" ? "suggested a change to" : "commented on";
    const m = layout({
      preheader: `${c.name} ${what} your shared trip.`,
      eyebrow: c.kind === "suggestion" ? "New suggestion" : "New comment",
      heading: `${c.name} ${what} your trip`,
      name: o.name?.trim().split(/\s+/)[0] || undefined,
      intro: [c.body.length > 300 ? c.body.slice(0, 300) + "…" : c.body, "You get at most one of these an hour for each trip, even if more notes come in."],
      cta: { label: "Open the shared trip", href: `${SITE}/t/${tripId}` },
      footer: `This is about your shared ${destId} trip on Pocketways.`,
    });
    await sendEmail({ to: o.email, subject: `${c.name} ${what} your trip`, ...m }, "tripComment");
  } catch (e) { console.error("trip comment email", e); }
}

/** The author deletes their own note; the trip owner can delete any. */
export async function deleteComment(id: string, cid: number, userId: string) {
  const { db, trip } = await tripOf(id);
  const [c] = await db.select().from(tripComments).where(and(eq(tripComments.id, cid), eq(tripComments.tripId, id)));
  if (!c) throw new ApiError(404, "comment not found");
  if (c.userId !== userId && trip.userId !== userId) throw new ApiError(403, "you can only delete your own comments");
  await db.delete(tripComments).where(eq(tripComments.id, cid));
  return { deleted: true };
}

/** Only the trip owner marks a suggestion done or reopens it. */
export async function setStatus(id: string, cid: number, status: unknown, userId: string) {
  const { db, trip } = await tripOf(id);
  if (trip.userId !== userId) throw new ApiError(403, "only the person who shared this trip can do that");
  if (status !== "open" && status !== "done") throw new ApiError(400, "bad status");
  const [c] = await db.update(tripComments).set({ status }).where(and(eq(tripComments.id, cid), eq(tripComments.tripId, id), eq(tripComments.kind, "suggestion"))).returning();
  if (!c) throw new ApiError(404, "suggestion not found");
  return view(c, userId);
}

/** Switches the viewer's reaction on or off and returns the new totals. */
export async function toggleReaction(id: string, emoji: unknown, userId: string) {
  if (!(EMOJIS as readonly string[]).includes(String(emoji))) throw new ApiError(400, "unknown reaction");
  const { db } = await tripOf(id);
  const e = String(emoji);
  const gone = await db.delete(tripReactions).where(and(eq(tripReactions.tripId, id), eq(tripReactions.userId, userId), eq(tripReactions.emoji, e))).returning({ e: tripReactions.emoji });
  if (!gone.length) await db.insert(tripReactions).values({ tripId: id, userId, emoji: e, created: now() }).onConflictDoNothing();
  const rows = await db.select({ emoji: tripReactions.emoji, userId: tripReactions.userId }).from(tripReactions).where(and(eq(tripReactions.tripId, id), inArray(tripReactions.emoji, [...EMOJIS])));
  return { reactions: totals(rows.map((r) => r.emoji)), myReactions: rows.filter((r) => r.userId === userId).map((r) => r.emoji) };
}
