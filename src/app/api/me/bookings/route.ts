import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { tripBookings } from "@/db/schema";
import { fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const MAX_PER_USER = 200;
const dest = z.string().regex(/^[a-z0-9-]{1,32}$/);
const clean = (n: number) => (v: string) => [...v].filter((c) => c >= " " && c !== "\u007f").join("").trim().slice(0, n);
const link = z.string().transform(clean(300)).refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), "the link must start with http:// or https://");
const body = z.object({
  destId: dest,
  kind: z.enum(["flight", "train", "bus", "stay", "ticket", "other"]),
  title: z.string().transform(clean(80)).pipe(z.string().min(1, "give the booking a title")),
  ref: z.string().default("").transform(clean(40)),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  link: link.default(""),
  note: z.string().default("").transform(clean(200)),
});

const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const userId = async () => (await auth())?.user?.id;

/** ?dest=goa lists my bookings for that trip, oldest date first. */
export async function GET(req: Request) {
  const uid = await userId();
  if (!uid) return fail(401, "sign in required");
  const d = dest.safeParse(new URL(req.url).searchParams.get("dest"));
  if (!d.success) return fail(400, "bad destination");
  try {
    const db = await getDb();
    const rows = await db.select().from(tripBookings).where(and(eq(tripBookings.userId, uid), eq(tripBookings.destId, d.data))).orderBy(desc(tripBookings.created));
    const list = rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, ref: r.ref, date: r.date, link: r.link, note: r.note }));
    list.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));
    return ok({ bookings: list });
  } catch (e) { return failDb(e); }
}

export async function POST(req: Request) {
  const uid = await userId();
  if (!uid) return fail(401, "sign in required");
  if (!(await allow("booking", uid, 40))) return fail(429, TOO_MANY);
  let p;
  try { p = body.safeParse(await req.json()); } catch { return fail(400, "bad json"); }
  if (!p.success) return fail(400, p.error.issues[0]?.message || "bad data");
  try {
    const db = await getDb();
    const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(tripBookings).where(eq(tripBookings.userId, uid));
    if (Number(n) >= MAX_PER_USER) return fail(429, `you can keep up to ${MAX_PER_USER} bookings. Delete some first`);
    const [row] = await db.insert(tripBookings).values({ ...p.data, userId: uid, created: Math.floor(Date.now() / 1000) }).returning();
    return ok({ id: row.id });
  } catch (e) { return failDb(e); }
}

/** ?id=12 removes one of my bookings. */
export async function DELETE(req: Request) {
  const uid = await userId();
  if (!uid) return fail(401, "sign in required");
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) return fail(400, "bad id");
  try {
    const db = await getDb();
    await db.delete(tripBookings).where(and(eq(tripBookings.id, id), eq(tripBookings.userId, uid)));
    return ok({ deleted: true });
  } catch (e) { return failDb(e); }
}
