import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimits, splitGroups } from "@/db/schema";
import { ApiError } from "./poll";
import { limit } from "./settings";
import { SplitError, applyOp, groupTitle, newData, newGroupId, parseData, parseOp, summarize, type GroupData } from "./split";

// sheets per hour and per person are admin settings now (lib/settings-defs.ts: limit.splitPerHour, limit.splitPerOwner)
const now = () => Math.floor(Date.now() / 1000);
const firstName = (n: string | null | undefined) => (String(n ?? "").trim().split(/\s+/)[0] ?? "").slice(0, 24);

export interface Who { id: string; name: string | null }
type Row = typeof splitGroups.$inferSelect;

/** Pure code throws SplitError; the API layer only knows ApiError, so translate at the edge. */
async function wrap<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof SplitError) throw new ApiError(e.status, e.message);
    throw e;
  }
}

/** What a signed-in person sees: the sheet without anyone's account id, plus which member (if any) is them. */
function view(row: Row, who: Who) {
  const d = parseData(row.data);
  return {
    id: row.id,
    title: row.title,
    created: row.created,
    updated: row.updated,
    rev: d.rev,
    owner: row.owner === who.id,
    me: d.members.find((m) => m.user === who.id)?.id ?? null,
    /** the person on the sheet the creator named this viewer as (picked from their earlier sheets), if they have not joined yet */
    invitedAs: d.members.find((m) => m.invited === who.id && !m.user)?.id ?? null,
    /** the person who made the sheet, by first name, for "X invited you" */
    ownerName: d.members.find((m) => m.user === row.owner)?.name ?? null,
    ownerMember: d.members.find((m) => m.user === row.owner)?.id ?? null,
    members: d.members.map((m) => ({ id: m.id, name: m.name, joined: !!m.user })),
    budget: d.budget ?? 0,
    expenses: d.expenses,
    settlements: d.settlements,
  };
}
export type GroupView = ReturnType<typeof view>;

export async function createGroup(body: unknown, ip: string, who: Who) {
  const b = (body && typeof body === "object" ? body : {}) as { title?: unknown; members?: unknown; people?: unknown };
  const title = groupTitle(b.title);
  if (!title) throw new ApiError(400, "give the sheet a title");
  const db = await getDb();
  // Same hourly allowance trick as polls: count first, refuse when it is used up.
  const bucket = `split:${ip}:${new Date().toISOString().slice(0, 13)}`;
  const [lim] = await db
    .insert(rateLimits)
    .values({ key: bucket, count: 1 })
    .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count} + 1` } })
    .returning({ count: rateLimits.count });
  if ((lim?.count ?? 0) > (await limit("splitPerHour"))) throw new ApiError(429, "too many sheets from this address, try again later");
  const [mine] = await db.select({ n: sql<number>`count(*)::int` }).from(splitGroups).where(eq(splitGroups.owner, who.id));
  const maxOwn = await limit("splitPerOwner");
  if ((mine?.n ?? 0) >= maxOwn) throw new ApiError(429, `you can have up to ${maxOwn} sheets`);

  const invited = await resolvePeople(db, who, Array.isArray(b.people) ? b.people : []);
  const data = newData({ id: who.id, name: firstName(who.name) }, Array.isArray(b.members) ? b.members : [], undefined, invited);
  const t = now();
  let row: Row | undefined;
  for (let i = 0; i < 5 && !row; i++) {
    [row] = await db.insert(splitGroups).values({ id: newGroupId(), owner: who.id, title, data, created: t, updated: t }).onConflictDoNothing().returning();
  }
  if (!row) throw new ApiError(500, "could not create the sheet, try again");
  return view(row, who);
}

type Db = Awaited<ReturnType<typeof getDb>>;
const REF = /^([a-f0-9]{8}):([a-f0-9]{6})$/;
const inSheet = (row: Row, d: GroupData, who: Who) => row.owner === who.id || d.members.some((m) => m.user === who.id);

/**
 * People the creator picked from their earlier sheets, sent as "sheet:member" references so no account id ever reaches
 * the browser. A reference only counts if the creator is on that sheet and the person there has an account.
 */
async function resolvePeople(db: Db, who: Who, refs: unknown[]): Promise<{ user: string; name: string }[]> {
  const wanted = refs.map((r) => REF.exec(String(r))).filter((m): m is RegExpExecArray => !!m).slice(0, 40);
  if (!wanted.length) return [];
  const rows = await db.select().from(splitGroups).where(inArray(splitGroups.id, [...new Set(wanted.map((m) => m[1]))]));
  const out = new Map<string, { user: string; name: string }>();
  for (const [, gid, mid] of wanted) {
    const row = rows.find((r) => r.id === gid);
    if (!row) continue;
    const d = parseData(row.data);
    if (!inSheet(row, d, who)) continue;
    const m = d.members.find((x) => x.id === mid);
    if (m?.user && m.user !== who.id && !out.has(m.user)) out.set(m.user, { user: m.user, name: m.name });
  }
  return [...out.values()];
}

export interface MyPerson { ref: string; name: string; sheets: number }

/** Everyone I have shared a sheet with, once each (the most recent sheet gives the reference). Most shared first. */
export async function listMyPeople(who: Who): Promise<MyPerson[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(splitGroups)
    .where(or(eq(splitGroups.owner, who.id), sql`${splitGroups.data} -> 'members' @> ${JSON.stringify([{ user: who.id }])}::jsonb`))
    .orderBy(desc(splitGroups.updated))
    .limit(100);
  const by = new Map<string, MyPerson>();
  for (const r of rows) {
    for (const m of parseData(r.data).members) {
      if (!m.user || m.user === who.id) continue;
      const hit = by.get(m.user);
      if (hit) hit.sheets++;
      else by.set(m.user, { ref: `${r.id}:${m.id}`, name: m.name, sheets: 1 });
    }
  }
  return [...by.values()].sort((a, b) => b.sheets - a.sheets || a.name.localeCompare(b.name));
}

async function load(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(splitGroups).where(eq(splitGroups.id, id));
  if (!row) throw new ApiError(404, "sheet not found");
  return { db, row };
}

/** Anyone signed in who has the link can open it (like polls); signed-out callers never get here. */
export async function getGroup(id: string, who: Who) {
  return view((await load(id)).row, who);
}

export interface MyGroup {
  id: string;
  title: string;
  updated: number;
  owner: boolean;
  /** invited: named on the sheet by its creator but has not joined yet */
  status: "joined" | "invited";
  people: number;
  /** who is on the sheet, and who of them has joined with an account */
  members: { name: string; joined: boolean }[];
  expenses: number;
  total: number;
}

/** Sheets this account made or joined, plus sheets it was invited to by name. Newest activity first. */
export async function listMyGroups(who: Who): Promise<MyGroup[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(splitGroups)
    .where(or(eq(splitGroups.owner, who.id), sql`${splitGroups.data} -> 'members' @> ${JSON.stringify([{ user: who.id }])}::jsonb`, sql`${splitGroups.data} -> 'members' @> ${JSON.stringify([{ invited: who.id }])}::jsonb`))
    .orderBy(desc(splitGroups.updated))
    .limit(100);
  return rows.map((r) => {
    const d = parseData(r.data);
    const joined = r.owner === who.id || d.members.some((m) => m.user === who.id);
    return { id: r.id, title: r.title, updated: r.updated, owner: r.owner === who.id, status: joined ? "joined" : "invited", people: d.members.length, members: d.members.map((m) => ({ name: m.name, joined: !!m.user })), expenses: d.expenses.length, total: summarize(d, null).total };
  });
}

/**
 * Applies one change to the latest stored data. The write only succeeds if nobody changed the sheet since we read it
 * (checked through `rev`); otherwise we read again and re-apply, so simultaneous edits are merged, not overwritten.
 */
export async function patchGroup(id: string, body: unknown, who: Who) {
  return wrap(async () => {
    const op = parseOp(body);
    const actor = { user: who.id, by: firstName(who.name) };
    for (let attempt = 0; attempt < 5; attempt++) {
      const { db, row } = await load(id);
      if (op.op === "renameGroup") {
        if (row.owner !== who.id) throw new ApiError(403, "only the person who made this sheet can rename it");
        const [hit] = await db.update(splitGroups).set({ title: op.title, updated: now() }).where(eq(splitGroups.id, id)).returning();
        return view(hit, who);
      }
      const d = parseData(row.data);
      const next: GroupData = applyOp(d, op, actor);
      const [hit] = await db
        .update(splitGroups)
        .set({ data: next, updated: now() })
        .where(and(eq(splitGroups.id, id), sql`coalesce((${splitGroups.data} ->> 'rev')::int, 1) = ${d.rev}`))
        .returning();
      if (hit) return view(hit, who);
    }
    throw new ApiError(409, "this sheet is being edited by several people, try again");
  });
}

/** Only the person who made the sheet can delete it. This cannot be undone. */
export async function deleteGroup(id: string, who: Who) {
  const { db, row } = await load(id);
  if (row.owner !== who.id) throw new ApiError(403, "only the person who made this sheet can delete it");
  await db.delete(splitGroups).where(eq(splitGroups.id, id));
  return { deleted: true };
}

/** Just the title, for the tab name. */
export async function groupTitleOf(id: string) {
  const db = await getDb();
  const [r] = await db.select({ title: splitGroups.title }).from(splitGroups).where(eq(splitGroups.id, id));
  return r?.title ?? null;
}
