import { desc, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { mailEditorApproved, mailEditorDeclined } from "@/lib/staff-mail";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, staff, staffRequests } from "@/db/schema";
import { adminId, forgetEditors } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { isAdminEmail } from "@/lib/admin-emails";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const email = z.string().trim().toLowerCase().email().max(200);

/** The editors, with the name and photo of those who have signed in. Admins only. */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const rows = await db.select({ email: staff.email, created: staff.created, addedBy: staff.addedBy, name: authUsers.name, image: authUsers.image }).from(staff).leftJoin(authUsers, eq(authUsers.email, staff.email)).orderBy(desc(staff.created));
    const requests = await db.select().from(staffRequests).orderBy(desc(staffRequests.created));
    return ok({ editors: rows, requests: requests.map((r) => ({ email: r.email, name: r.name, note: r.note, created: r.created })) });
  } catch (e) { return failDb(e); }
}

/** Gives someone editor access. They need to sign in with that Google account to use it. */
export async function POST(req: Request) {
  const me = await adminId();
  if (!me) return fail(404, "not found");
  let body: unknown;
  try { body = await req.json(); } catch { return fail(400, "bad json"); }
  const e = email.safeParse((body as { email?: unknown })?.email);
  if (!e.success) return fail(400, "That doesn't look like an email address");
  if (isAdminEmail(e.data)) return fail(400, "That person is already an admin");
  try {
    const db = await getDb();
    const added = await db.insert(staff).values({ email: e.data, role: "editor", addedBy: me, created: Math.floor(Date.now() / 1000) }).onConflictDoNothing().returning({ e: staff.email });
    const [req] = await db.delete(staffRequests).where(eq(staffRequests.email, e.data)).returning({ name: staffRequests.name }); // approving a request
    if (added.length) {
      after(() => mailEditorApproved(e.data, req?.name)); // tell them, whether they asked or an admin added them
      await audit(await actorEmail(), "Editor added", e.data);
    }
    forgetEditors();
    return ok({ added: e.data });
  } catch (x) { return failDb(x); }
}

/** ?email=... takes editor access away. */
export async function DELETE(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  const q = new URL(req.url).searchParams;
  const decline = q.get("request");
  const e = email.safeParse(decline ?? q.get("email"));
  if (!e.success) return fail(400, "bad email");
  try {
    const db = await getDb();
    if (decline) { // ?request=... declines someone's request
      const [gone] = await db.delete(staffRequests).where(eq(staffRequests.email, e.data)).returning({ name: staffRequests.name });
      if (gone) { after(() => mailEditorDeclined(e.data, gone.name)); await audit(await actorEmail(), "Editor request declined", e.data); }
      return ok({ declined: e.data });
    }
    const [removed] = await db.delete(staff).where(eq(staff.email, e.data)).returning({ e: staff.email });
    if (removed) await audit(await actorEmail(), "Editor removed", e.data);
    forgetEditors();
    return ok({ removed: e.data });
  } catch (x) { return failDb(x); }
}
