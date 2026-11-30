import { getDb } from "@/db";
import { staff } from "@/db/schema";
import { isAdminEmail } from "./admin-emails";

export type Role = "admin" | "editor";

// Editors live in the database. Sessions are read on many requests, so the list is kept in memory for a short while.
const TTL = 30_000;
const g = globalThis as unknown as { __twstaff?: { at: number; emails: Set<string> } };

/** Forget the remembered list, so a change to the team shows straight away on this server. */
export const forgetEditors = () => { g.__twstaff = undefined; };

async function editorEmails(): Promise<Set<string>> {
  const hit = g.__twstaff;
  if (hit && Date.now() - hit.at < TTL) return hit.emails;
  try {
    const db = await getDb();
    const rows = await db.select({ email: staff.email }).from(staff);
    const emails = new Set(rows.map((r) => r.email));
    g.__twstaff = { at: Date.now(), emails };
    return emails;
  } catch {
    return hit?.emails ?? new Set(); // database trouble: no one gets extra access
  }
}

/** Admin (from ADMIN_EMAILS), editor (added by an admin) or null. */
export async function roleOfEmail(email?: string | null): Promise<Role | null> {
  const e = email?.trim().toLowerCase();
  if (!e) return null;
  if (isAdminEmail(e)) return "admin";
  return (await editorEmails()).has(e) ? "editor" : null;
}
