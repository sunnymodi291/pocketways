import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { errorDaily, errorLog } from "@/db/schema";
import { alertAdmins } from "./alerts";

/**
 * A small error tracker of our own: every error the server, the daily job or a visitor's browser reports lands here as
 * ONE row per kind of error (same place, same message), with a count and the last time it happened. Admins read them
 * on the Errors page, and the first time a new kind of error appears the admins get one email.
 */
export type ErrorSource = "api" | "server" | "cron" | "email" | "travelpayouts" | "browser";

const seen = new Map<string, number>(); // so a loop that fails 1000 times a second writes once every few seconds
const clean = (s: string, n: number) => s.replace(/\u0000/g, "").slice(0, n);
// keep ids, emails and long numbers out of the grouping, so "user 123 not found" and "user 456 not found" are one error
const shape = (m: string) => m.replace(/\S+@\S+/g, "<email>").replace(/[0-9a-f]{8,}|\d+/gi, "#");

/** Writes one error down. Never throws and never waits for anyone: a logging problem must not become another error. */
export async function logError(source: ErrorSource, err: unknown, path = ""): Promise<void> {
  // on your own machine errors are mostly half-finished edits and reloads: only a live site is tracked (set ERROR_LOG_DEV=1 to try it locally)
  if (process.env.NODE_ENV !== "production" && process.env.ERROR_LOG_DEV !== "1") return;
  try {
    const message = clean(err instanceof Error ? `${err.name}: ${err.message}` : typeof err === "string" ? err : (JSON.stringify(err) ?? "unknown"), 500);
    const stack = clean(err instanceof Error ? (err.stack ?? "") : "", 4000);
    const where = stack.split("\n").find((l) => /\bat\b|@/.test(l)) ?? "";
    const fp = createHash("sha1")
      .update(`${source}|${shape(message)}|${path.split("?")[0]}|${source === "browser" ? "" : where.replace(/:\d+:\d+/g, "")}`)
      .digest("hex")
      .slice(0, 16);
    const nowMs = Date.now();
    if ((seen.get(fp) ?? 0) > nowMs - 3000) return;
    seen.set(fp, nowMs);
    if (seen.size > 500) seen.clear();
    const now = Math.floor(nowMs / 1000);
    const db = await getDb();
    const [r] = await db
      .insert(errorLog)
      .values({ fp, source, message, stack, path: clean(path.split("?")[0], 200), first: now, last: now })
      .onConflictDoUpdate({ target: errorLog.fp, set: { count: sql`${errorLog.count} + 1`, last: now, resolved: false } })
      .returning({ count: errorLog.count });
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(nowMs);
    await db.insert(errorDaily).values({ fp, day, count: 1 }).onConflictDoUpdate({ target: [errorDaily.fp, errorDaily.day], set: { count: sql`${errorDaily.count} + 1` } });
    if (r?.count === 1) {
      await alertAdmins(
        `error:${fp}`,
        `New error on Pocketways: ${message.slice(0, 80)}`,
        "A new error appeared",
        [`Where: ${source}${path ? ` (${path.split("?")[0]})` : ""}`, message],
        "/admin/errors",
      );
    }
  } catch (e) {
    console.error("error log", e);
  }
}
