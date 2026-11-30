import { auth } from "@/auth";
import { isAdminEmail } from "./admin-emails";

/** True when the signed-in user is an admin. For pages and API routes. */
export async function isAdmin() {
  return isAdminEmail((await auth())?.user?.email);
}

/** The signed-in admin's user id, or null for everyone else. */
export async function adminId() {
  const s = await auth();
  return isAdminEmail(s?.user?.email) ? (s?.user?.id ?? null) : null;
}