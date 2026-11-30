import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { DbNotConfigured, getDb } from "@/db";
import { catalogItems, destinations } from "@/db/schema";
import { isAdmin } from "@/lib/admin";
import { destinationWriteSchema, originSchema, vibeSchema } from "@/lib/destination-schema";
import { loadCatalogFresh, refreshCatalog } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const now = () => Math.floor(Date.now() / 1000);
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const KINDS = ["destination", "origin", "vibe"] as const;
type Kind = (typeof KINDS)[number];
const SCHEMA: Record<Kind, z.ZodType<{ id: string }>> = { destination: destinationWriteSchema, origin: originSchema, vibe: vibeSchema };
const kindOf = (req: Request): Kind | null => {
  const k = new URL(req.url).searchParams.get("kind") ?? "destination";
  return (KINDS as readonly string[]).includes(k) ? (k as Kind) : null;
};

/** Everything in the catalog, as stored. */
export async function GET() {
  if (!(await isAdmin())) return fail(404, "not found");
  try {
    return ok(await loadCatalogFresh());
  } catch (e) { return failDb(e); }
}

/** Create or replace one item (?kind=destination|origin|vibe). The body is the item itself. */
export async function PUT(req: Request) {
  if (!(await isAdmin())) return fail(404, "not found");
  const kind = kindOf(req);
  if (!kind) return fail(400, "bad kind");
  let body: unknown;
  try { body = await req.json(); } catch { return fail(400, "bad json"); }
  const parsed = SCHEMA[kind].safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return fail(400, `${first.path.join(".") || kind}: ${first.message}`);
  }
  const item = parsed.data;
  try {
    const db = await getDb();
    let created: boolean;
    if (kind === "destination") {
      const [row] = await db.select({ p: destinations.position }).from(destinations).where(eq(destinations.id, item.id));
      created = !row;
      if (row) await db.update(destinations).set({ data: item as never, updated: now() }).where(eq(destinations.id, item.id));
      else {
        const [{ top }] = await db.select({ top: max(destinations.position) }).from(destinations);
        await db.insert(destinations).values({ id: item.id, position: (top ?? -1) + 1, data: item as never, updated: now() });
      }
    } else {
      const same = and(eq(catalogItems.kind, kind), eq(catalogItems.id, item.id));
      const [row] = await db.select({ p: catalogItems.position }).from(catalogItems).where(same);
      created = !row;
      if (row) await db.update(catalogItems).set({ data: item as never, updated: now() }).where(same);
      else {
        const [{ top }] = await db.select({ top: max(catalogItems.position) }).from(catalogItems).where(eq(catalogItems.kind, kind));
        await db.insert(catalogItems).values({ kind, id: item.id, position: (top ?? -1) + 1, data: item as never, updated: now() });
      }
    }
    refreshCatalog();
    return ok({ saved: item.id, created });
  } catch (e) { return failDb(e); }
}

/** ?kind=...&id=goa removes one item. */
export async function DELETE(req: Request) {
  if (!(await isAdmin())) return fail(404, "not found");
  const kind = kindOf(req);
  if (!kind) return fail(400, "bad kind");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]{2,32}$/.test(id)) return fail(400, "bad id");
  try {
    const db = await getDb();
    if (kind === "destination") await db.delete(destinations).where(eq(destinations.id, id));
    else await db.delete(catalogItems).where(and(eq(catalogItems.kind, kind), eq(catalogItems.id, id)));
    refreshCatalog();
    return ok({ deleted: id });
  } catch (e) { return failDb(e); }
}