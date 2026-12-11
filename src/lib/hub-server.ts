import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { packLists, splitGroups, tripHubs } from "@/db/schema";
import { destOf } from "./engine";
import { applyLock, cleanTitle, cleanVote, HUB_ID, HubError, leader, MAX_DEST, MAX_VOTERS, parseNew, progress, tally, type DateOption, type HubData, type HubVote, type Tally } from "./hub";
import { createPack } from "./pack-server";
import { ApiError } from "./poll";
import { createGroup } from "./split-server";

type Row = typeof tripHubs.$inferSelect;
const now = () => Math.floor(Date.now() / 1000);
const asApi = (e: unknown): never => { if (e instanceof HubError) throw new ApiError(400, e.message); throw e; };

export interface HubView {
  id: string;
  title: string;
  from: string;
  dests: Tally[];
  dates: (Tally & DateOption)[];
  /** the organiser's suggestion: a clear leader that is not locked yet */
  suggest: { dest: string | null; date: string | null };
  locked: HubData["locked"];
  voters: number;
  mode: "single" | "multi";
  /** everyone who has voted, oldest first, so the group can see who picked what */
  people: { name: string; dests: string[]; dates: string[]; me: boolean; from: string | null; budget: number | null }[];
  mine: boolean;
  myVote: { name: string; dests: string[]; dates: string[]; from: string | null; budget: number | null } | null;
  packId: string | null;
  splitId: string | null;
  progress: ReturnType<typeof progress>;
  updated: number;
}

function view(r: Row, me: string | null, voter: string | null): HubView {
  const d = r.data;
  const dests = tally(d, "dests");
  const dates = tally(d, "dates").map((t) => ({ ...t, ...d.dates.find((x) => x.id === t.id)! }));
  const mine = !!me && r.owner === me;
  const v = voter ? d.votes[voter] : undefined;
  return {
    id: r.id, title: r.title, from: d.from, dests, dates,
    suggest: { dest: d.locked.dest ? null : leader(dests), date: d.locked.date ? null : leader(dates) },
    locked: d.locked, voters: Object.keys(d.votes).length, mode: d.mode ?? "multi", mine,
    people: Object.entries(d.votes).sort((a, b) => a[1].at - b[1].at).map(([k, x], i) => ({ name: x.name || `Friend ${i + 1}`, dests: x.dests, dates: x.dates, me: k === voter, from: x.from ?? null, budget: x.budget ?? null })),
    myVote: v ? { name: v.name, dests: v.dests, dates: v.dates, from: v.from ?? null, budget: v.budget ?? null } : null,
    packId: d.packId ?? null, splitId: d.splitId ?? null, progress: progress(d), updated: r.updated,
  };
}

async function load(id: string, tidy = true): Promise<Row> {
  if (!HUB_ID.test(id)) throw new ApiError(404, "trip not found");
  const db = await getDb();
  const [r] = await db.select().from(tripHubs).where(eq(tripHubs.id, id)).limit(1);
  if (!r) throw new ApiError(404, "trip not found");
  return tidy ? dropDeleted(db, r) : r;
}

/** A packing list or cost sheet can be deleted on its own page. Forget the link then, so the hub offers to start a new one. */
async function dropDeleted(db: Awaited<ReturnType<typeof getDb>>, r: Row): Promise<Row> {
  const d = r.data;
  if (!d.packId && !d.splitId) return r;
  const [pack, split] = await Promise.all([
    d.packId ? db.select({ id: packLists.id }).from(packLists).where(eq(packLists.id, d.packId)).limit(1) : Promise.resolve([{ id: "" }]),
    d.splitId ? db.select({ id: splitGroups.id }).from(splitGroups).where(eq(splitGroups.id, d.splitId)).limit(1) : Promise.resolve([{ id: "" }]),
  ]);
  const gonePack = !!d.packId && !pack.length, goneSplit = !!d.splitId && !split.length;
  if (!gonePack && !goneSplit) return r;
  const data = { ...d };
  if (gonePack) delete data.packId;
  if (goneSplit) delete data.splitId;
  const [row] = await db.update(tripHubs).set({ data }).where(eq(tripHubs.id, r.id)).returning();
  return row ?? { ...r, data };
}

const MAX_OWN = 30;
export async function createHub(body: unknown, owner: string): Promise<{ id: string }> {
  try {
    const { title, data } = parseNew(body);
    const db = await getDb();
    const mine = await db.select({ id: tripHubs.id }).from(tripHubs).where(eq(tripHubs.owner, owner)).limit(MAX_OWN + 1);
    if (mine.length >= MAX_OWN) throw new ApiError(429, `you can have up to ${MAX_OWN} group trips`);
    const t = now();
    for (let i = 0; i < 5; i++) {
      const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
      const [hit] = await db.insert(tripHubs).values({ id, owner, title, data, created: t, updated: t }).onConflictDoNothing().returning({ id: tripHubs.id });
      if (hit) return { id: hit.id };
    }
    throw new ApiError(500, "could not create the trip, try again");
  } catch (e) { return asApi(e); }
}

/** Public: anyone with the link sees the votes. `me` only decides whether the organiser's controls show. */
export async function getHub(id: string, me: string | null, voter: string | null): Promise<HubView> {
  return view(await load(id), me, voter);
}

/** One person's vote. Places and dates that are already locked keep their votes as they were. */
export async function voteHub(id: string, body: unknown, gate?: Promise<boolean>): Promise<HubView> {
  try {
    const r = await load(id, false); // a vote needs the votes only, not the pack and split checks
    const d = r.data;
    const prev = d.votes[(body as { voter?: string } | null)?.voter ?? ""];
    const { voter, vote } = cleanVote(d, body, prev);
    if (!prev && Object.keys(d.votes).length >= MAX_VOTERS) throw new ApiError(429, "this trip already has the most people it can hold");
    let next: HubVote | null = vote;
    if (vote) next = { ...vote, dests: d.locked.dest ? (prev?.dests ?? []) : vote.dests, dates: d.locked.date ? (prev?.dates ?? []) : vote.dates };
    if (next && !next.dests.length && !next.dates.length && !next.from) next = null;
    if (gate && !(await gate)) throw new ApiError(429, "too many requests, slow down");
    const db = await getDb();
    const path = sql`ARRAY['votes', ${voter}]::text[]`;
    const [row] = await db.update(tripHubs)
      .set({ data: next ? sql`jsonb_set(${tripHubs.data}, ${path}, ${JSON.stringify(next)}::jsonb, true)` : sql`${tripHubs.data} #- ${path}`, updated: now() })
      .where(eq(tripHubs.id, id)).returning();
    return view(row, null, voter);
  } catch (e) { return asApi(e); }
}

interface Who { id: string; name: string | null }
/** The organiser's changes: lock or unlock the place and dates, rename, and start the packing list or cost sheet. */
export async function patchHub(id: string, body: unknown, who: Who, ip: string): Promise<HubView> {
  try {
    const only = body && typeof body === "object" ? Object.keys(body) : [];
    const r = await load(id, !(only.length > 0 && only.every((k) => k === "lock"))); // locking or reopening needs no pack and split check
    if (r.owner !== who.id) throw new ApiError(403, "only the person who started the trip can change it");
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const db = await getDb();
    let data = r.data, title = r.title;
    if (b.lock) data = { ...data, locked: applyLock(data, b.lock).locked };
    if (typeof b.title === "string") { title = cleanTitle(b.title); if (!title) throw new HubError("give the trip a name"); }
    if (typeof b.addDest === "string") {
      if (!destOf(b.addDest)) throw new HubError("that place is not on the list");
      if (data.dests.includes(b.addDest)) throw new HubError("that place is already an option");
      if (data.dests.length >= MAX_DEST) throw new HubError(`a trip can have up to ${MAX_DEST} places to choose from`);
      if (data.locked.dest) throw new HubError("the place is already locked in");
      data = { ...data, dests: [...data.dests, b.addDest] };
    }
    if (b.createPack) {
      if (data.packId) throw new ApiError(409, "there is already a packing list");
      const dest = data.locked.dest, date = data.dates.find((x) => x.id === data.locked.date);
      if (!dest || !date) throw new ApiError(400, "lock the place and the dates first, so the list fits the trip");
      const days = Math.round((Date.parse(date.end) - Date.parse(date.start)) / 864e5) + 1;
      const made = await createPack({ dest, from: data.from, month: Number(date.start.slice(5, 7)), days: Math.min(60, Math.max(1, days)), group: "friends", data: {} }, who.id);
      data = { ...data, packId: made.id };
    }
    if (b.createSplit) {
      if (data.splitId) throw new ApiError(409, "there is already a cost sheet");
      const made = (await createGroup({ title }, ip, who)) as { id: string };
      data = { ...data, splitId: made.id };
    }
    // the packing list follows the locked place and dates: lock a different one and the list is rebuilt for it (ticks are kept)
    const lockedDate = data.dates.find((x) => x.id === data.locked.date);
    const syncPack = b.lock && data.packId && data.locked.dest && lockedDate
      ? db.update(packLists).set({ destId: data.locked.dest, month: Number(lockedDate.start.slice(5, 7)), days: Math.min(60, Math.max(1, Math.round((Date.parse(lockedDate.end) - Date.parse(lockedDate.start)) / 864e5) + 1)), updated: now() }).where(eq(packLists.id, data.packId))
      : null;
    const [[row]] = await Promise.all([db.update(tripHubs).set({ data, title, updated: now() }).where(eq(tripHubs.id, id)).returning(), syncPack]);
    return view(row, who.id, null);
  } catch (e) { return asApi(e); }
}

export async function deleteHub(id: string, who: Who): Promise<{ deleted: true }> {
  const r = await load(id);
  if (r.owner !== who.id) throw new ApiError(403, "only the person who started the trip can delete it");
  const db = await getDb();
  await db.delete(tripHubs).where(eq(tripHubs.id, id));
  return { deleted: true };
}

export interface MyHub { id: string; title: string; dest: string | null; from: string; options: number; dates: { start: string; end: string } | null; voters: number; progress: HubView["progress"]; updated: number }
export async function listMyHubs(owner: string): Promise<MyHub[]> {
  const db = await getDb();
  const rows = await db.select().from(tripHubs).where(eq(tripHubs.owner, owner)).orderBy(desc(tripHubs.updated)).limit(MAX_OWN);
  return rows.map((r) => ({ id: r.id, title: r.title, dest: r.data.locked.dest ?? null, from: r.data.from, options: r.data.dests.length, dates: r.data.dates.find((x) => x.id === r.data.locked.date) ?? null, voters: Object.keys(r.data.votes).length, progress: progress(r.data), updated: r.updated }));
}

