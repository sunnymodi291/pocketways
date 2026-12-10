import { auth } from "@/auth";
import { isOwnerEmail, roleOfEmail, type Role } from "./staff-roles";

export { forgetEditors, roleOfEmail, type Role } from "./staff-roles";

/** The signed-in person with their role, or null when they are neither an admin nor an editor. */
export async function staffMember(): Promise<{ id: string; role: Role; name: string; email: string } | null> {
  const s = await auth();
  const id = s?.user?.id;
  if (!id) return null;
  const role = await roleOfEmail(s.user.email);
  return role ? { id, role, name: s.user.name ?? "", email: (s.user.email ?? "").toLowerCase() } : null;
}

/** True when the signed-in user is an admin. For pages and API routes. */
export async function isAdmin() {
  return (await roleOfEmail((await auth())?.user?.email)) === "admin";
}

/** The signed-in admin's user id, or null for everyone else. */
export async function adminId() {
  const s = await auth();
  return (await roleOfEmail(s?.user?.email)) === "admin" ? (s?.user?.id ?? null) : null;
}

/** The signed-in owner's user id (an email in ADMIN_EMAILS), or null. Only owners can make or remove admins. */
export async function ownerId() {
  const s = await auth();
  return isOwnerEmail(s?.user?.email) ? (s?.user?.id ?? null) : null;
}

/** The signed-in admin's or editor's user id, or null for everyone else. For the tools both can use. */
export async function staffId() {
  return (await staffMember())?.id ?? null;
}
