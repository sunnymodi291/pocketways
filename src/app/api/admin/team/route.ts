import { desc, eq } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { mailAccessRemoved, mailAdminAdded, mailAdminRemoved, mailAdminGranted, mailEditorApproved, mailEditorDeclined } from "@/lib/staff-mail";
import { DbNotConfigured, getDb } from "@/db";
import { authUsers, staff, staffRequests } from "@/db/schema";
import { adminId, forgetEditors, ownerId } from "@/lib/admin";
import { actorEmail, audit } from "@/lib/audit";
import { isAdminEmail } from "@/lib/admin-emails";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const failDb = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));
const roleSchema = z.enum(["editor", "admin"]).default("editor");
const email = z.string().trim().toLowerCase().email().max(200);

/** The editors, with the name and photo of those who have signed in. Admins only. */
export async function GET() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const db = await getDb();
    const rows = await db.select({ email: staff.email, role: staff.role, created: staff.created, addedBy: staff.addedBy, name: authUsers.name, image: authUsers.image }).from(staff).leftJoin(authUsers, eq(authUsers.email, staff.email)).orderBy(desc(staff.created));
    const requests = await db.select().from(staffRequests).orderBy(desc(staffRequests.created));
    const viewerIsOwner = !!(await ownerId());
    return ok({ viewerIsOwner, editors: rows, requests: requests.map((r) => ({ email: r.email, name: r.name, note: r.note, created: r.created })) });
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
  const role = roleSchema.safeParse((body as { role?: unknown })?.role);
  if (!role.success) return fail(400, "bad role");
  if (isAdminEmail(e.data)) return fail(400, "That person is already an admin");
  // only owners (ADMIN_EMAILS) can make admins, so an admin account that gets taken over cannot spread
  if (role.data === "admin" && !(await ownerId())) return fail(403, "Only an owner can make admins");
  try {
    const db = await getDb();
    const by = await actorEmail(); // read once; the audit lines are written after the answer is sent
    if (role.data === "admin") {
      const [was] = await db.select({ role: staff.role }).from(staff).where(eq(staff.email, e.data)).limit(1);
      await db.insert(staff).values({ email: e.data, role: "admin", addedBy: me, created: Math.floor(Date.now() / 1000) }).onConflictDoUpdate({ target: staff.email, set: { role: "admin" } });
      if (was?.role !== "admin") {
        after(() => mailAdminGranted(e.data));
        after(() => mailAdminAdded(e.data, by)); // the owners hear about every new admin
        after(() => audit(by, "Admin added", e.data));
      }
      forgetEditors();
      return ok({ added: e.data, role: "admin" });
    }
    // making an editor never lowers an admin
    const added = await db.insert(staff).values({ email: e.data, role: "editor", addedBy: me, created: Math.floor(Date.now() / 1000) }).onConflictDoNothing().returning({ e: staff.email });
    const [req] = await db.delete(staffRequests).where(eq(staffRequests.email, e.data)).returning({ name: staffRequests.name }); // approving a request
    if (added.length) {
      after(() => mailEditorApproved(e.data, req?.name, !!req)); // tell them, whether they asked or an admin added them
      after(() => audit(by, "Editor added", e.data));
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
      if (gone) { const by = await actorEmail(); after(() => mailEditorDeclined(e.data, gone.name)); after(() => audit(by, "Editor request declined", e.data)); }
      return ok({ declined: e.data });
    }
    if (isAdminEmail(e.data)) return fail(400, "Owners are set on the server and can't be removed here");
    const [cur] = await db.select({ role: staff.role }).from(staff).where(eq(staff.email, e.data)).limit(1);
    if (cur?.role === "admin" && !(await ownerId())) return fail(403, "Only an owner can remove admins");
    const [removed] = await db.delete(staff).where(eq(staff.email, e.data)).returning({ e: staff.email });
    if (removed) {
      after(() => mailAccessRemoved(e.data, cur?.role === "admin" ? "admin" : "editor"));
      const by = await actorEmail();
      if (cur?.role === "admin") after(() => mailAdminRemoved(e.data, by)); // the owners hear about it too
      after(() => audit(by, cur?.role === "admin" ? "Admin removed" : "Editor removed", e.data));
    }
    forgetEditors();
    return ok({ removed: e.data });
  } catch (x) { return failDb(x); }
}
