import { desc } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb } from "@/db";
import { auditLog } from "@/db/schema";

/** The signed-in admin's email, for the "who" in the log. */
export async function actorEmail(): Promise<string> {
  return ((await auth())?.user?.email ?? "unknown").toLowerCase();
}

/** Writes one line to the audit log. Never throws: a log problem must not stop the change that is being logged. */
export async function audit(actor: string, action: string, detail = "", max = 500): Promise<void> {
  try {
    const db = await getDb();
    await db.insert(auditLog).values({ at: Math.floor(Date.now() / 1000), actor, action, detail: detail.slice(0, max) });
  } catch (e) { console.error("audit", e); }
}

export interface AuditRow { id: number; at: number; actor: string; action: string; detail: string }

export async function recentAudit(n = 100): Promise<AuditRow[]> {
  try {
    const db = await getDb();
    return await db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(n);
  } catch (e) { console.error("audit read", e); return []; }
}
