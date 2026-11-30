import { asc } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { destinations } from "@/db/schema";
import { parseDestination } from "./destination-schema";
import { DESTINATIONS, setDestinations } from "./destinations-store";
import type { Destination } from "./types";

const TTL = 60_000; // how long a server instance trusts what it loaded
const RETRY = 15_000; // after a database error, try again sooner

const g = globalThis as unknown as { __twdest?: { t: number; ttl: number } };

/**
 * Reads the destinations from Neon and makes them the ones the app uses (see `setDestinations`).
 * If the database cannot be reached, the list loaded last time stays in use (empty on a fresh start), and a retry
 * happens soon. Add destinations in /admin/destinations.
 */
export async function ensureDestinations(force = false): Promise<Destination[]> {
  const hit = g.__twdest;
  if (!force && hit && Date.now() - hit.t < hit.ttl) return DESTINATIONS;
  let ttl = TTL;
  try {
    const db = await getDb();
    const rows = await db.select().from(destinations).orderBy(asc(destinations.position), asc(destinations.id));
    setDestinations(rows.map((r) => parseDestination(r.data)).filter((d): d is Destination => !!d));
  } catch (e) {
    if (!(e instanceof DbNotConfigured)) console.error("destinations: could not load, keeping the last list", e);
    ttl = RETRY;
  }
  g.__twdest = { t: Date.now(), ttl };
  return DESTINATIONS;
}