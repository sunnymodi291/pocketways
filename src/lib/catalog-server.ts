import { asc } from "drizzle-orm";
import { revalidateTag, unstable_cache } from "next/cache";
import { DbNotConfigured, getDb } from "@/db";
import { catalogItems, destinations } from "@/db/schema";
import { parseDestination, parseOrigin, parseVibe } from "./destination-schema";
import { DESTINATIONS, ORIGINS, VIBES, setCatalog, type Catalog } from "./catalog-store";

type Loaded = Catalog & { version: string };
const live = (): Catalog => ({ destinations: DESTINATIONS, origins: ORIGINS, vibes: VIBES });

/**
 * One round trip to the database for everything (destinations, home cities, vibes): both queries go in a single
 * batched request. The result is kept in Next's shared cache, so most requests never touch the database at all.
 */
async function loadFromDb(): Promise<Loaded> {
  const db = await getDb();
  const [d, c] = await db.batch([
    db.select().from(destinations).orderBy(asc(destinations.position), asc(destinations.id)),
    db.select().from(catalogItems).orderBy(asc(catalogItems.position), asc(catalogItems.id)),
  ]);
  const by = (kind: string) => c.filter((r) => r.kind === kind).map((r) => r.data);
  return {
    destinations: d.map((r) => parseDestination(r.data)).filter((x) => !!x) as Catalog["destinations"],
    origins: by("origin").map(parseOrigin).filter((x) => !!x) as Catalog["origins"],
    vibes: by("vibe").map(parseVibe).filter((x) => !!x) as Catalog["vibes"],
    version: [...d, ...c].reduce((m, r) => Math.max(m, r.updated), 0) + ":" + d.length + ":" + c.length,
  };
}

const TAG = "catalog";
const cached = unstable_cache(loadFromDb, ["catalog-v1"], { revalidate: 300, tags: [TAG] });

const RETRY = 15_000; // after a database error, try again soon
const g = globalThis as unknown as { __twcat?: { version: string; failedAt: number } };

/**
 * Makes the database content the live one for this server (see `setCatalog`) and returns it.
 * If the database cannot be reached, the content loaded last time stays in use (empty on a fresh start).
 */
export async function ensureCatalog(): Promise<Catalog> {
  const last = g.__twcat;
  if (last && last.failedAt && Date.now() - last.failedAt < RETRY) return live();
  try {
    const c = await cached();
    // also when the shared lists are empty: a hot reload (dev) or a fresh module copy starts them empty while this flag survives
    if (g.__twcat?.version !== c.version || g.__twcat?.failedAt || !DESTINATIONS.length) {
      setCatalog(c); // only when something changed, so concurrent renders never reshuffle the arrays
      g.__twcat = { version: c.version, failedAt: 0 };
    }
  } catch (e) {
    if (!(e instanceof DbNotConfigured)) console.error("catalog: could not load, keeping the last content", e);
    g.__twcat = { version: g.__twcat?.version ?? "", failedAt: Date.now() };
  }
  return live();
}

/** Straight from the database, skipping every cache. For the admin page, which must show what is stored. */
export const loadCatalogFresh = async (): Promise<Catalog> => {
  const { version, ...rest } = await loadFromDb();
  void version;
  return rest;
};

/** After an admin edit: drop the shared cache so the next request reads the database. */
export function refreshCatalog() {
  revalidateTag(TAG, { expire: 0 });
  g.__twcat = undefined;
}
