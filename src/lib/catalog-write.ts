import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { catalogItems, destinations } from "@/db/schema";
import { destinationWriteSchema, originSchema, vibeSchema } from "./destination-schema";
import { refreshCatalog } from "./catalog-server";

export const KINDS = ["destination", "origin", "vibe"] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (k: string): k is Kind => (KINDS as readonly string[]).includes(k);

const SCHEMA: Record<Kind, z.ZodType<{ id: string }>> = { destination: destinationWriteSchema, origin: originSchema, vibe: vibeSchema };
const now = () => Math.floor(Date.now() / 1000);

/** Checks an item against its schema. Returns the cleaned item, or the first problem in words. */
export function parseItem(kind: Kind, body: unknown): { ok: true; item: { id: string } } | { ok: false; error: string } {
  const parsed = SCHEMA[kind].safeParse(body);
  if (parsed.success) return { ok: true, item: parsed.data };
  const first = parsed.error.issues[0];
  return { ok: false, error: `${first.path.join(".") || kind}: ${first.message}` };
}

/** Creates or replaces one item in the live catalog. Returns whether it was new. */
export async function saveItem(kind: Kind, item: { id: string }): Promise<boolean> {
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
  return created;
}

/** Removes one item from the live catalog. */
export async function deleteItem(kind: Kind, id: string) {
  const db = await getDb();
  if (kind === "destination") await db.delete(destinations).where(eq(destinations.id, id));
  else await db.delete(catalogItems).where(and(eq(catalogItems.kind, kind), eq(catalogItems.id, id)));
  refreshCatalog();
}
