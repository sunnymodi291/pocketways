import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sharedTrips } from "@/db/schema";
import { ensureDestinations } from "@/lib/destinations-server";
import { destOf, evaluate, guideState, itinerary, originOf, type DayPlan } from "@/lib/engine";

export const SHARE_ID = /^[a-f0-9]{8}$/;

export interface SharedTripData {
  id: string;
  destId: string;
  destName: string;
  fromId: string;
  fromName: string;
  days: number;
  travelers: number;
  stay: string;
  month: number;
  perPerson: number;
  group: number;
  modeName: string | null;
  plan: DayPlan[];
  edited: boolean;
}

/** Loads a shared trip and works out its costs and itinerary on the server. Null when it does not exist. */
export async function loadSharedTrip(id: string): Promise<SharedTripData | null> {
  if (!SHARE_ID.test(id)) return null;
  await ensureDestinations();
  let row;
  try {
    const db = await getDb();
    [row] = await db.select().from(sharedTrips).where(eq(sharedTrips.id, id));
  } catch {
    return null; // database not configured or unreachable: behave like "not found"
  }
  if (!row) return null;
  const d = destOf(row.destId);
  const o = originOf(row.fromId);
  if (!d || !o) return null;
  const st = guideState({ from: row.fromId, days: row.days, travelers: row.travelers, month: row.month, stay: row.stay as "budget" });
  const ev = evaluate(st, d);
  const edited = !!row.plan && row.plan.length === row.days;
  return {
    id,
    destId: d.id,
    destName: d.name,
    fromId: o.id,
    fromName: o.name,
    days: row.days,
    travelers: row.travelers,
    stay: row.stay,
    month: row.month,
    perPerson: Math.round(ev.cost.total),
    group: Math.round(ev.cost.total * row.travelers),
    modeName: ev.mode?.name ?? null,
    plan: edited ? row.plan! : itinerary(st, ev),
    edited,
  };
}