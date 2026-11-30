import { asc } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { destinations } from "@/db/schema";
import { SEED_DESTINATIONS, setDestinations } from "./data";
import { parseDestination } from "./destination-schema";
import type { Destination } from "./types";

const TTL = 60_000; // how long a server instance trusts what it loaded
const RETRY = 15_000; // after a database error, try again sooner

const g = globalThis as unknown as { __twdest?: { t: number; ttl: number; list: Destination[] } };
const now = () => Math.floor(Date.now() / 1000);

/**
 * Reads the destinations from Neon and makes them the ones the app uses (see `setDestinations`).
 * An empty table is filled from the built-in list. If the database is not set up or cannot be reached, the built-in
 * list is used, so the site keeps working.
 */
export async function ensureDestinations(force = false): Promise<Destination[]> {
  const hit = g.__twdest;
  if (!force && hit && Date.now() - hit.t < hit.ttl) return hit.list;
  let list: Destination[] = SEED_DESTINATIONS;
  let ttl = TTL;
  try {
    const db = await getDb();
    let rows = await db.select().from(destinations).orderBy(asc(destinations.position), asc(destinations.id));
    if (!rows.length) {
      await db.insert(destinations).values(SEED_DESTINATIONS.map((d, i) => ({ id: d.id, position: i, data: d, updated: now() }))).onConflictDoNothing();
      rows = await db.select().from(destinations).orderBy(asc(destinations.position), asc(destinations.id));
    }
    const valid = rows.map((r) => parseDestination(r.data)).filter((d): d is Destination => !!d);
    if (valid.length) list = valid;
  } catch (e) {
    if (!(e instanceof DbNotConfigured)) console.error("destinations: using the built-in list", e);
    ttl = RETRY;
  }
  setDestinations(list);
  g.__twdest = { t: Date.now(), ttl, list };
  return list;
}