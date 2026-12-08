import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { packLists } from "@/db/schema";
import { ApiError } from "./poll";
import { applyOp, cleanData, PACK_ID, PackError, parseMeta, parseOp, type PackData, type PackMeta } from "./pack-share";

export interface SharedPack extends PackMeta { id: string; data: PackData; updated: number; mine: boolean }

const asApi = (e: unknown): never => {
  if (e instanceof PackError) throw new ApiError(400, e.message);
  throw e;
};

/** Starts a shared list from the trip and whatever you have ticked so far. Signed-in people only. */
export async function createPack(body: unknown, owner: string): Promise<{ id: string }> {
  try {
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    const meta = parseMeta(b);
    const data = cleanData(b.data);
    const id = randomBytes(6).toString("hex");
    const db = await getDb();
    await db.insert(packLists).values({ id, owner, destId: meta.dest, fromId: meta.from, month: meta.month, days: meta.days, group: meta.group, data, updated: Math.floor(Date.now() / 1000) });
    return { id };
  } catch (e) {
    return asApi(e);
  }
}

export async function getPack(id: string, me: string): Promise<SharedPack> {
  if (!PACK_ID.test(id)) throw new ApiError(404, "list not found");
  const db = await getDb();
  const [r] = await db.select().from(packLists).where(eq(packLists.id, id)).limit(1);
  if (!r) throw new ApiError(404, "list not found");
  return { id: r.id, dest: r.destId, from: r.fromId, month: r.month, days: r.days, group: r.group as PackMeta["group"], data: r.data, updated: r.updated, mine: r.owner === me };
}

/** One tick, extra added, removed or ticked, applied to the newest list so nobody's change is lost. */
export async function patchPack(id: string, body: unknown, me: string): Promise<SharedPack> {
  try {
    const op = parseOp(body);
    const cur = await getPack(id, me);
    const data = applyOp(cur.data, op);
    const db = await getDb();
    const updated = Math.floor(Date.now() / 1000);
    await db.update(packLists).set({ data, updated }).where(eq(packLists.id, id));
    return { ...cur, data, updated };
  } catch (e) {
    return asApi(e);
  }
}

export async function deletePack(id: string, me: string): Promise<{ deleted: true }> {
  const cur = await getPack(id, me);
  if (!cur.mine) throw new ApiError(403, "only the person who shared the list can delete it");
  const db = await getDb();
  await db.delete(packLists).where(eq(packLists.id, id));
  return { deleted: true };
}
