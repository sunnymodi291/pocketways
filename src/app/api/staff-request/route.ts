import { eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { mailEditorRequest } from "@/lib/staff-mail";
import { auth } from "@/auth";
import { DbNotConfigured, getDb } from "@/db";
import { staffRequests } from "@/db/schema";
import { roleOfEmail } from "@/lib/staff-roles";
import { fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { featureOff } from "@/lib/settings";

export const dynamic = "force-dynamic";
/** Someone waiting may nudge the admins once a day. */
const DAY = 24 * 3600;
const canRemind = (last: number | null) => last === null || Date.now() / 1000 - last >= DAY;
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));

/** Whether the signed-in person already has access or has a request waiting. */
export async function GET() {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!s?.user?.id || !email) return fail(401, "sign in first");
  try {
    if (await roleOfEmail(email)) return ok({ state: "member" });
    const db = await getDb();
    const [row] = await db.select({ reminded: staffRequests.reminded }).from(staffRequests).where(eq(staffRequests.email, email));
    return ok({ state: row ? "waiting" : "none", canRemind: !!row && canRemind(row.reminded) });
  } catch (e) { return failDb(e); }
}

/** Asks the admins for editor access. One request per person. */
export async function POST(req: Request) {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!s?.user?.id || !email) return fail(401, "sign in first");
  const off = await featureOff("editorRequests");
  if (off) return fail(off.status, off.error);
  if (!(await allow("staffreq", s.user.id, 5))) return fail(429, TOO_MANY);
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

/** The person waiting nudges the admins with one more email. Allowed once a day, and it replaces the automatic reminder. */
export async function PUT() {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!s?.user?.id || !email) return fail(401, "sign in first");
  try {
    const db = await getDb();
    const [row] = await db.select().from(staffRequests).where(eq(staffRequests.email, email));
    if (!row) return fail(404, "You have no request waiting");
    if (!canRemind(row.reminded)) return fail(429, "You already reminded the admins today. Please try again tomorrow.");
    await db.update(staffRequests).set({ reminded: Math.floor(Date.now() / 1000) }).where(eq(staffRequests.email, email));
    after(() => mailEditorRequest({ name: row.name, email, note: row.note, reminder: true }));
    return ok({ state: "waiting", canRemind: false });
  } catch (e) { return failDb(e); }
}
