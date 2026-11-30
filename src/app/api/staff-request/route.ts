import { eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { mailEditorRequest } from "@/lib/staff-mail";
import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { staffRequests } from "@/db/schema";
import { roleOfEmail } from "@/lib/staff-roles";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));

/** Whether the signed-in person already has access or has a request waiting. */
export async function GET() {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!s?.user?.id || !email) return fail(401, "sign in first");
  try {
    if (await roleOfEmail(email)) return ok({ state: "member" });
    const db = await getDb();
    const [row] = await db.select({ e: staffRequests.email }).from(staffRequests).where(eq(staffRequests.email, email));
    return ok({ state: row ? "waiting" : "none" });
  } catch (e) { return failDb(e); }
}

/** Asks the admins for editor access. One request per person. */
export async function POST(req: Request) {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!s?.user?.id || !email) return fail(401, "sign in first");
  let body: unknown;
  try { body = await req.json(); } catch { body = {}; }
  const note = z.string().trim().max(300).safeParse((body as { note?: unknown })?.note ?? "");
  if (!note.success) return fail(400, "That note is too long");
  try {
    if (await roleOfEmail(email)) return fail(409, "You already have access");
    const db = await getDb();
    const added = await db.insert(staffRequests).values({ email, userId: s.user.id, name: s.user.name ?? "", note: note.data, created: Math.floor(Date.now() / 1000) }).onConflictDoNothing().returning({ e: staffRequests.email });
    if (added.length) after(() => mailEditorRequest({ name: s.user.name ?? "", email, note: note.data })); // only the first time, so repeats don't email again
    return ok({ state: "waiting" });
  } catch (e) { return failDb(e); }
}
