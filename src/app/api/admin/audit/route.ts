import { desc, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { authUsers, auditLog } from "@/db/schema";
import { adminId } from "@/lib/admin";
import { actorEmail, audit, recentAudit } from "@/lib/audit";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
const MAX_LISTED = 300;

/** Every line that is about who has admin or editor access. */
export const TEAM_ACTIONS = ["Admin added", "Admin removed", "Editor added", "Editor removed", "Editor request declined"];

/**
 * The latest changes to settings and access, newest first. Admins only.
 * With ?team=1: only the changes to who is an admin or editor (up to 300), each with the name of the person it was about.
 */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  if (new URL(req.url).searchParams.get("team") !== "1") return ok({ rows: await recentAudit(100) });
  try {
    const db = await getDb();
    const rows = await db.select().from(auditLog).where(inArray(auditLog.action, TEAM_ACTIONS)).orderBy(desc(auditLog.id)).limit(300);
    const emails = [...new Set([...rows.map((r) => r.detail.toLowerCase()), ...rows.map((r) => r.actor.toLowerCase())])].filter((e) => e.includes("@")).slice(0, 400);
    const names = emails.length ? await db.select({ email: authUsers.email, name: authUsers.name }).from(authUsers).where(inArray(sql`lower(${authUsers.email})`, emails)) : [];
    return ok({ rows, names: Object.fromEntries(names.map((n) => [(n.email ?? "").toLowerCase(), n.name ?? ""])) });
  } catch (e) { console.error("team audit", e); return fail(500, "server error"); }
}

const stamp = (s: number) => new Date(s * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/**
 * Deletes the whole log. Admins only. Deleting is itself written as the first new line, and that line lists every entry
 * that was removed (when, what, by whom), so the log always shows who emptied it and exactly what went.
 */
export async function DELETE() {
  if (!(await adminId())) return fail(404, "not found");
  try {
    const who = await actorEmail();
    const db = await getDb();
    const rows = await db.select().from(auditLog).orderBy(desc(auditLog.id));
    await db.delete(auditLog);
    const lines = rows.slice(0, MAX_LISTED).map((r) => `${stamp(r.at)} · ${r.action}${r.detail ? ": " + r.detail.replace(/\s*\n\s*/g, " / ") : ""} · by ${r.actor}`);
    if (rows.length > MAX_LISTED) lines.push(`…and ${rows.length - MAX_LISTED} older entries`);
    await audit(who, "Audit log deleted", [`${rows.length} ${rows.length === 1 ? "entry" : "entries"} removed`, ...lines].join("\n"), 30_000);
    return ok({ cleared: rows.length });
  } catch (e) {
    console.error("audit clear", e);
    return fail(500, "server error");
  }
}
