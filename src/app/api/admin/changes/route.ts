import { desc, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { mailChangeRejected } from "@/lib/staff-mail";
import { DbNotConfigured, getDb } from "@/db";
import { catalogChanges } from "@/db/schema";
import { staffMember } from "@/lib/admin";
import { isKind, parseItem, saveItem } from "@/lib/catalog-write";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const RECENT = 40; // how many decided requests are listed next to the waiting ones

/**
 * Changes editors asked for. An admin sees every waiting request and the latest decided ones.
 * An editor sees only their own.
 */
export async function GET() {
  const me = await staffMember();
  if (!me) return fail(404, "not found");
  try {
    const db = await getDb();
    const all = await db.select().from(catalogChanges).orderBy(desc(catalogChanges.created)).limit(300);
    const mine = me.role === "admin" ? all : all.filter((c) => c.authorId === me.id);
    const waiting = mine.filter((c) => c.status === "pending");
    const decided = mine.filter((c) => c.status !== "pending").slice(0, RECENT);
    return ok({ changes: [...waiting, ...decided] });
  } catch (e) { return failDb(e); }
}

const decision = z.object({ id: z.number().int().positive(), decision: z.enum(["approve", "reject"]), note: z.string().trim().max(300).optional() });

/** An admin approves (the change goes live) or rejects (with an optional note) a waiting request. */
export async function POST(req: Request) {
  const me = await staffMember();
  if (!me) return fail(404, "not found");
  if (me.role !== "admin") return fail(403, "only an admin can approve changes");
  let body: unknown;
  try { body = await req.json(); } catch { return fail(400, "bad json"); }
  const d = decision.safeParse(body);
  if (!d.success) return fail(400, "bad request");
  try {
    const db = await getDb();
    const [row] = await db.select().from(catalogChanges).where(eq(catalogChanges.id, d.data.id));
    if (!row) return fail(404, "not found");
    if (row.status !== "pending") return fail(409, "this request was already decided");
    const stamp = { reviewedBy: me.name || me.email, reviewed: Math.floor(Date.now() / 1000), note: d.data.note || null };
    if (d.data.decision === "reject") {
      await db.update(catalogChanges).set({ ...stamp, status: "rejected" }).where(eq(catalogChanges.id, row.id));
      const rec = row.data as Record<string, unknown>;
      if (row.authorEmail) after(() => mailChangeRejected(row.authorEmail, { name: row.authorName, kind: row.kind === "origin" ? "city" : row.kind, item: String(row.kind === "vibe" ? rec.label : rec.name) || row.itemId, note: d.data.note }));
      return ok({ id: row.id, status: "rejected" });
    }
    if (!isKind(row.kind)) return fail(400, "bad kind");
    const parsed = parseItem(row.kind, row.data);
    if (!parsed.ok) return fail(400, parsed.error);
    await saveItem(row.kind, parsed.item);
    await db.update(catalogChanges).set({ ...stamp, status: "approved" }).where(eq(catalogChanges.id, row.id));
    return ok({ id: row.id, status: "approved", kind: row.kind, item: parsed.item });
  } catch (e) { return failDb(e); }
}
