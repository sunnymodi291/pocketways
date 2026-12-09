import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { fareTips, reminders } from "@/db/schema";
import { validUnsubscribe } from "@/lib/unsubscribe";

export const dynamic = "force-dynamic";

const page = (title: string, body: string, status = 200) =>
  new NextResponse(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:system-ui,sans-serif;background:#fff3ec;color:#111;display:grid;place-items:center;min-height:100vh;margin:0"><main style="max-width:420px;padding:24px;text-align:center"><h1 style="font-size:22px">${title}</h1><p style="color:#5c5047">${body}</p><p><a href="/" style="color:#f3652f">Back to Pocketways</a></p></main></body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

/** One click from an email: removes every reminder for that user. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const u = q.get("u") ?? "";
  const t = q.get("t") ?? "";
  if (!u || !t || !validUnsubscribe(u, t)) return page("Link not valid", "This unsubscribe link is not valid. You can also turn reminders off from your account page.", 400);
  try {
    const db = await getDb();
    await db.delete(reminders).where(eq(reminders.userId, u));
    await db.delete(fareTips).where(eq(fareTips.userId, u));
  } catch {
    return page("Something went wrong", "We couldn't update your reminders. Please try again, or delete them from your account page.", 500);
  }
  return page("You're unsubscribed", "We removed all your reminders. You won't get any more reminder emails from Pocketways.");
}