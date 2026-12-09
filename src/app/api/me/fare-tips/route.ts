import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb } from "@/db";
import { fareTips, userData } from "@/db/schema";
import { watchedPlaces } from "@/lib/fare-tip-job";
import { fail, handle, ok, readJson } from "@/lib/http";
import { originOf } from "@/lib/engine";
import { ensureCatalog } from "@/lib/catalog-server";
import { IATA } from "@/lib/engine";

export const dynamic = "force-dynamic";

const uid = async () => (await auth())?.user?.id ?? null;

/** Is price-drop tips on for this account, from which city, and for which saved places. */
export async function GET() {
  try {
    const id = await uid();
    if (!id) return fail(401, "sign in to manage price-drop tips");
    const db = await getDb();
    const [[t], [u]] = await Promise.all([db.select().from(fareTips).where(eq(fareTips.userId, id)), db.select({ saved: userData.saved }).from(userData).where(eq(userData.userId, id))]);
    return ok({ on: !!t, from: t?.fromId ?? null, places: watchedPlaces(u?.saved ?? []) });
  } catch (e) { return handle(e); }
}

/** Turn tips on (or change the city). Needs the city to fly from. */
export async function PUT(req: Request) {
  try {
    const id = await uid();
    if (!id) return fail(401, "sign in to turn on price-drop tips");
    await ensureCatalog();
    const b = (await readJson(req)) as { from?: unknown };
    const from = typeof b.from === "string" ? b.from : "";
    if (!originOf(from) || !IATA[from]) return fail(400, "pick the city you fly from");
    const db = await getDb();
    await db.insert(fareTips).values({ userId: id, fromId: from, created: Math.floor(Date.now() / 1000) }).onConflictDoUpdate({ target: fareTips.userId, set: { fromId: from } });
    return ok({ on: true, from });
  } catch (e) { return handle(e); }
}

export async function DELETE() {
  try {
    const id = await uid();
    if (!id) return fail(401, "sign in to manage price-drop tips");
    const db = await getDb();
    await db.delete(fareTips).where(eq(fareTips.userId, id));
    return ok({ on: false });
  } catch (e) { return handle(e); }
}
