/**
 * Server only. Admins are the emails listed in ADMIN_EMAILS (comma separated), set in Vercel or .env and never
 * committed. The list is read here and nowhere else; it is never sent to the browser, only a yes or no for the
 * person who is signed in.
 */
export const isAdminEmail = (email?: string | null) => {
  const e = email?.trim().toLowerCase();
  if (!e) return false;
  return (process.env.ADMIN_EMAILS ?? "").split(",").some((a) => a.trim().toLowerCase() === e);
};