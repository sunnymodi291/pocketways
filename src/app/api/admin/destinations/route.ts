import { and, asc, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { DbNotConfigured, getDb } from "@/db";
import { destinations } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { destinationSchema } from "@/lib/destination-schema";
import { ensureDestinations } from "@/lib/destinations-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const now = () => Math.floor(Date.now() / 1000);
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const refresh = async () => {
  await ensureDestinations(true);
  revalidatePath("/", "layout");
};

/** All destinations, as stored. */
export async function GET() {
  if (!(await isAdmin())) return fail(403, "admins only");
  try {
    const list = await ensureDestinations(true);
    return ok({ destinations: list });
  } catch (e) { return failDb(e); }
}

/** Create or replace one destination. The body is the destination itself. */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return fail(403, "admins only");
  let body: unknown;
  try { body = await req.json(); } catch { return fail(400, "bad json"); }
  const parsed = destinationSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(400, `${first.path.join(".") || "destination"}: ${first.message}`);
  }
  const d = parsed.data;
  try {
    const db = await getDb();
    const [row] = await db.select({ position: destinations.position }).from(destinations).where(eq(destinations.id, d.id));
    if (row) {
      await db.update(destinations).set({ data: d as never, updated: now() }).where(eq(destinations.id, d.id));
    } else {
      const [{ top }] = await db.select({ top: max(destinations.position) }).from(destinations);
      await db.insert(destinations).values({ id: d.id, position: (top ?? -1) + 1, data: d as never, updated: now() });
    }
    await refresh();
    return ok({ saved: d.id, created: !row });
  } catch (e) { return failDb(e); }
}

/** ?id=goa removes one destination. At least one must remain. */
export async function DELETE(req: Request) {
  if (!(await isAdmin())) return fail(403, "admins only");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]{2,32}$/.test(id)) return fail(400, "bad id");
  try {
    const db = await getDb();
    const rows = await db.select({ id: destinations.id }).from(destinations).orderBy(asc(destinations.position));
    if (rows.length <= 1) return fail(400, "keep at least one destination");
    await db.delete(destinations).where(and(eq(destinations.id, id)));
    await refresh();
    return ok({ deleted: id });
  } catch (e) { return failDb(e); }
}