import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { mailChangeSubmitted } from "@/lib/staff-mail";
import { DbNotConfigured, getDb } from "@/db";
import { catalogChanges } from "@/db/schema";
import { staffMember } from "@/lib/admin";
import { deleteItem, isKind, parseItem, saveItem, type Kind } from "@/lib/catalog-write";
import { loadCatalogFresh } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const now = () => Math.floor(Date.now() / 1000);
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const kindOf = (req: Request): Kind | null => {
  const k = new URL(req.url).searchParams.get("kind") ?? "destination";
  return isKind(k) ? k : null;
};

/** Everything in the catalog, as stored. Admins and editors. */
export async function GET() {
  if (!(await staffMember())) return fail(404, "not found");
  try {
    return ok(await loadCatalogFresh());
  } catch (e) { return failDb(e); }
}

/**
 * Create or replace one item (?kind=destination|origin|vibe). The body is the item itself.
 * An admin's change goes live. An editor's change is stored as a request and goes live only when an admin approves it.
 */
export async function PUT(req: Request) {
  const me = await staffMember();
  if (!me) return fail(404, "not found");
  const kind = kindOf(req);
  if (!kind) return fail(400, "bad kind");
  let body: unknown;
  try { body = await req.json(); } catch { return fail(400, "bad json"); }
  const parsed = parseItem(kind, body);
  if (!parsed.ok) return fail(400, parsed.error);
  const item = parsed.item;
  try {
    if (me.role === "admin") return ok({ saved: item.id, created: await saveItem(kind, item) });

    // an editor: one waiting request per item, so saving again replaces their earlier one
    const db = await getDb();
    const mine = and(eq(catalogChanges.kind, kind), eq(catalogChanges.itemId, item.id), eq(catalogChanges.authorId, me.id), eq(catalogChanges.status, "pending"));
    const [open] = await db.select({ id: catalogChanges.id }).from(catalogChanges).where(mine);
    if (open) await db.update(catalogChanges).set({ data: item as never, created: now() }).where(eq(catalogChanges.id, open.id));
    else {
      await db.insert(catalogChanges).values({ kind, itemId: item.id, data: item as never, authorId: me.id, authorName: me.name, authorEmail: me.email, created: now() });
      const live = (await loadCatalogFresh()) as unknown as Record<string, { id: string }[]>;
      const isNew = !(live[kind === "destination" ? "destinations" : kind === "origin" ? "origins" : "vibes"] ?? []).some((x) => x.id === item.id);
      const rec = item as unknown as Record<string, unknown>;
      after(() => mailChangeSubmitted({ author: me.name || me.email, kind: kind === "origin" ? "city" : kind, name: String(kind === "vibe" ? rec.label : rec.name) || item.id, isNew })); // a replacement of an earlier request does not email again
    }
    return ok({ saved: item.id, pending: true });
  } catch (e) { return failDb(e); }
}

/** ?kind=...&id=goa removes one item. Admins only: editors cannot delete anything. */
export async function DELETE(req: Request) {
  const me = await staffMember();
  if (!me) return fail(404, "not found");
  if (me.role !== "admin") return fail(403, "editors can't delete");
  const kind = kindOf(req);
  if (!kind) return fail(400, "bad kind");
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-z0-9-]{2,32}$/.test(id)) return fail(400, "bad id");
  try {
    await deleteItem(kind, id);
    return ok({ deleted: id });
  } catch (e) { return failDb(e); }
}
