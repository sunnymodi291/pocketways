import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { and, eq, sql } from "drizzle-orm";
import NextAuth, { type DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import { getDb } from "@/db";
import { isAdminEmail } from "@/lib/admin-emails";
import { getSettings } from "@/lib/settings";
import { roleOfEmail } from "@/lib/staff-roles";
import { authAccounts, authSessions, authUsers, authVerificationTokens } from "@/db/schema";

declare module "next-auth" {
  interface Session {
    user: { id: string; createdAt?: string; /** only ever about the signed-in person themselves */ isAdmin?: boolean; isEditor?: boolean } & DefaultSession["user"];
  }
}

/**
 * Google sign-in with sessions stored in Neon. Works on any domain, including *.vercel.app.
 * Sign-in asks for basic profile access only; Calendar access is requested later (see lib/google-calendar.ts).
 * Env: AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET.
 */
export const { handlers, auth, signIn, signOut } = NextAuth(async () => {
  const db = await getDb();
  return {
    adapter: DrizzleAdapter(db, {
      usersTable: authUsers,
      accountsTable: authAccounts,
      sessionsTable: authSessions,
      verificationTokensTable: authVerificationTokens,
    }),
    providers: [Google],
    session: { strategy: "database" },
    trustHost: true,
    callbacks: {
      // The sign-up lock (admin Settings). Only a brand-new person is turned away: anyone with an account, and every admin and editor, still gets in.
      async signIn({ user, profile }) {
        // Admin and editor rights follow the email address, so only an address Google says it has verified may sign in
        if ((profile as { email_verified?: boolean } | undefined)?.email_verified === false) return false;
        const email = user.email?.toLowerCase();
        if (!email || (await getSettings())["signups.open"]) return true;
        if (isAdminEmail(email) || (await roleOfEmail(email))) return true;
        const [existing] = await db.select({ id: authUsers.id }).from(authUsers).where(eq(sql`lower(${authUsers.email})`, email)).limit(1);
        return existing ? true : "/?signups=closed";
      },
      async session({ session, user }) {
        session.user.id = user.id;
        if (isAdminEmail(user.email)) session.user.isAdmin = true; // a yes for this person only, never the list of admins
        else if ((await roleOfEmail(user.email)) === "editor") session.user.isEditor = true;
        const created = (user as { createdAt?: Date }).createdAt;
        if (created) session.user.createdAt = new Date(created).toISOString();
        return session;
      },
    },
    events: {
      // The adapter only stores tokens when an account is first linked. Re-authorising (for example to
      // add Calendar access) must refresh the stored tokens and scope as well.
      async signIn({ account }) {
        if (account?.provider !== "google" || !account.providerAccountId) return;
        const set: Partial<typeof authAccounts.$inferInsert> = {};
        if (account.access_token) set.access_token = account.access_token;
        if (account.refresh_token) set.refresh_token = account.refresh_token;
        if (account.expires_at) set.expires_at = account.expires_at;
        if (account.scope) set.scope = account.scope;
        if (!Object.keys(set).length) return;
        await db.update(authAccounts).set(set).where(and(eq(authAccounts.provider, "google"), eq(authAccounts.providerAccountId, account.providerAccountId)));
      },
    },
  };
});