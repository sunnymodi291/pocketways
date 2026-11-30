import { auth } from "@/auth";

/** Admins are the emails listed in ADMIN_EMAILS (comma separated). It is set in Vercel or .env, never committed. */
export const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/** True when the signed-in user is an admin. */
export async function isAdmin() {
  const email = (await auth())?.user?.email?.toLowerCase();
  return !!email && adminEmails().includes(email);
}