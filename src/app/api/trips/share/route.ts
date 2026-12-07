import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { rateLimits, sharedTrips } from "@/db/schema";
import { ensureCatalog } from "@/lib/catalog-server";
import { destOf, originOf } from "@/lib/engine";
import { fail, ok } from "@/lib/http";
import { featureOff, limit } from "@/lib/settings";

export const dynamic = "force-dynamic";
const ID = /^[a-f0-9]{8}$/;

const slot = z.object({
  time: z.string().max(40),
  text: z.string().max(400),
  kind: z.enum(["travel", "stay", "sight", "meal", "free"]),
  meal: z.object({ veg: z.string().max(300), nonveg: z.string().max(300) }).optional(),
});
const day = z.object({
  day: z.number().int().min(1).max(40),
  title: z.string().max(160),
  items: z.array(z.string().max(400)).max(40),
  slots: z.array(slot).max(30),
  tip: z.string().max(400).optional(),
  spend: z.number().min(0).max(1_000_000),
});
const body = z.object({
  destId: z.string().regex(/^[a-z0-9-]{1,32}$/),
  from: z.string().regex(/^[a-z0-9-]{1,32}$/),
  days: z.number().int().min(1).max(15),
  travelers: z.number().int().min(1).max(20).default(2),
  stay: z.enum(["hostel", "budget", "mid", "luxury"]).default("budget"),
  month: z.number().int().min(1).max(12),
  /** the sharer's edited itinerary; leave out to share the suggested one */
  plan: z.array(day).max(15).optional(),
});

/** Same content whatever the key order jsonb gives back. */
const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [c]) => a.localeCompare(c))) : x));

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
const now = () => Math.floor(Date.now() / 1000);
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));

/** Create a public link for a trip. Signed-in users only. */
export async function POST(req: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  const off = await featureOff("share");
  if (off) return fail(off.status, off.error);
  let parsed;
  try { parsed = body.safeParse(await req.json()); } catch { return fail(400, "bad json"); }
  if (!parsed.success) return fail(400, "bad data");
  const b = parsed.data;
  await ensureCatalog();
  if (!destOf(b.destId) || !originOf(b.from)) return fail(400, "unknown destination or city");
  if (b.plan && b.plan.length !== b.days) return fail(400, "plan does not match the trip length");

  try {
    const db = await getDb();
    // the same trip, dates and plan again: hand back the link that already exists
    const same = await db.select().from(sharedTrips).where(and(
      eq(sharedTrips.userId, userId), eq(sharedTrips.destId, b.destId), eq(sharedTrips.fromId, b.from), eq(sharedTrips.days, b.days),
      eq(sharedTrips.travelers, b.travelers), eq(sharedTrips.stay, b.stay), eq(sharedTrips.month, b.month),
    ));
    const dup = same.find((r) => canon(r.plan ?? null) === canon(b.plan ?? null));
    if (dup) return ok({ id: dup.id, path: `/t/${dup.id}`, existing: true });

    const bucket = `share:${userId}:${new Date().toISOString().slice(0, 13)}`;
    const [row] = await db.select().from(rateLimits).where(eq(rateLimits.key, bucket));
    if ((row?.count ?? 0) >= (await limit("sharesPerHour"))) return fail(429, "too many links this hour, try again later");
    const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(sharedTrips).where(eq(sharedTrips.userId, userId));
    if (Number(n) >= (await limit("sharesPerUser"))) return fail(429, "you have reached the limit of shared links. Delete some first");
    await db.insert(rateLimits).values({ key: bucket, count: 1 }).onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } });

    let id = randomId();
    for (let i = 0; i < 5; i++) {
      const [hit] = await db.select({ id: sharedTrips.id }).from(sharedTrips).where(eq(sharedTrips.id, id));
      if (!hit) break;
      id = randomId();
    }
    await db.insert(sharedTrips).values({ id, userId, destId: b.destId, fromId: b.from, days: b.days, travelers: b.travelers, stay: b.stay, month: b.month, plan: b.plan ?? null, created: now() });
    return ok({ id, path: `/t/${id}` });
  } catch (e) { return failDb(e); }
}

/** My shared links. */
export async function GET() {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  try {
    const db = await getDb();
    const rows = await db.select().from(sharedTrips).where(eq(sharedTrips.userId, userId)).orderBy(desc(sharedTrips.created));
    return ok({ shares: rows.map((r) => ({ id: r.id, destId: r.destId, from: r.fromId, days: r.days, created: r.created })) });
  } catch (e) { return failDb(e); }
}

/** Remove one of my links (?id=abcd1234), or all of them (?all=1). */
export async function DELETE(req: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  const q = new URL(req.url).searchParams;
  if (q.get("all") === "1") {
    try {
      const db = await getDb();
      await db.delete(sharedTrips).where(eq(sharedTrips.userId, userId));
      return ok({ deleted: true });
    } catch (e) { return failDb(e); }
  }
  const id = q.get("id") ?? "";
  if (!ID.test(id)) return fail(400, "bad id");
  try {
    const db = await getDb();
    await db.delete(sharedTrips).where(and(eq(sharedTrips.id, id), eq(sharedTrips.userId, userId)));
    return ok({ deleted: true });
  } catch (e) { return failDb(e); }
}