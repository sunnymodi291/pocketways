import { getDb } from "@/db";
import { staff } from "@/db/schema";
import { adminEmailList, isAdminEmail } from "./admin-emails";

export type Role = "admin" | "editor";

/**
 * Who can do what.
 *  - Owners: the emails in ADMIN_EMAILS. Set on the server, always admins, and the only ones who can make or remove other admins.
 *  - Admins made from the dashboard, and editors: stored in the database.
 * Sessions are read on many requests, so the database list is kept in memory for a short while.
 */
const TTL = 30_000;
const g = globalThis as unknown as { __twstaff?: { at: number; roles: Map<string, Role> } };

/** Forget the remembered list, so a change to the team shows straight away on this server. */
export const forgetEditors = () => { g.__twstaff = undefined; };

async function staffRoles(): Promise<Map<string, Role>> {
  const hit = g.__twstaff;
  if (hit && Date.now() - hit.at < TTL) return hit.roles;
  try {
    const db = await getDb();
    const rows = await db.select({ email: staff.email, role: staff.role }).from(staff);
    const roles = new Map<string, Role>(rows.map((r) => [r.email, r.role === "admin" ? "admin" : "editor"]));
    g.__twstaff = { at: Date.now(), roles };
    return roles;
  } catch {
    return hit?.roles ?? new Map(); // database trouble: no one gets extra access
  }
}

/** True for the emails in ADMIN_EMAILS: the owners. Only they can make or remove admins. */
export const isOwnerEmail = (email?: string | null) => isAdminEmail(email);

/** Admin (an owner, or made an admin by an owner), editor (added by an admin) or null. */
export async function roleOfEmail(email?: string | null): Promise<Role | null> {
  const e = email?.trim().toLowerCase();
  if (!e) return null;
  if (isAdminEmail(e)) return "admin";
  return (await staffRoles()).get(e) ?? null;
}

/** Every admin address: the owners and the admins made from the dashboard. For emailing them. Server only. */
export async function allAdminEmails(): Promise<string[]> {
  const out = new Set(adminEmailList());
  for (const [e, r] of await staffRoles()) if (r === "admin") out.add(e);
  return [...out];
}
