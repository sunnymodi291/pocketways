import { auth } from "@/auth";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { DbNotConfigured, getDb } from "@/db";
import { chatThreads } from "@/db/schema";
import { fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const MAX_BYTES = 100_000;
const KEEP_SECS = 7 * 86400;
const id = z.string().max(32);

const message = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().min(1).max(1000),
  at: z.number().int().positive(),
  places: z.array(id).max(4).optional(),
  filters: z.record(z.string().max(20), z.unknown()).optional(),
  error: z.boolean().optional(),
  links: z.array(z.object({
    label: z.string().max(80),
    href: z.string().regex(/^https:\/\//).max(700),
    sponsored: z.boolean().optional(),
    kind: z.literal("flight").optional(),
    dest: id.optional(), from: id.optional(),
    month: z.number().int().min(1).max(12).optional(),
    price: z.number().int().min(0).max(10_000_000).optional(),
  })).max(8).optional(),
});
const body = z.object({ messages: z.array(message).max(40) });

const unavailable = (e: unknown) => (e instanceof DbNotConfigured ? fail(503, "database not configured") : (console.error(e), fail(500, "server error")));

/** The signed-in person's own chat with the trip assistant, kept so it follows them to every device. Only they can read or change it. */
export async function GET() {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  try {
    const db = await getDb();
    const [row] = await db.select().from(chatThreads).where(eq(chatThreads.userId, userId));
    const cutoff = Date.now() - KEEP_SECS * 1000;
    return ok({ messages: (row?.messages ?? []).filter((m) => m.at > cutoff) });
  } catch (e) { return unavailable(e); }
}

/** Saves the conversation. An empty list erases it. */
export async function PUT(req: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  if (!(await allow("chat-sync", userId, 240, 3600))) return fail(429, TOO_MANY);
  const text = await req.text();
  if (text.length > MAX_BYTES) return fail(413, "too large");
  let parsed;
  try { parsed = body.safeParse(JSON.parse(text)); } catch { return fail(400, "bad json"); }
  if (!parsed.success) return fail(400, "bad data");
  try {
    const db = await getDb();
    if (!parsed.data.messages.length) { await db.delete(chatThreads).where(eq(chatThreads.userId, userId)); return ok({ ok: true }); }
    const v = { messages: parsed.data.messages as never, updated: Math.floor(Date.now() / 1000) };
    await db.insert(chatThreads).values({ userId, ...v }).onConflictDoUpdate({ target: chatThreads.userId, set: v });
    return ok({ ok: true });
  } catch (e) { return unavailable(e); }
}

export async function DELETE() {
  const userId = (await auth())?.user?.id;
  if (!userId) return fail(401, "sign in required");
  try {
    const db = await getDb();
    await db.delete(chatThreads).where(eq(chatThreads.userId, userId));
    return ok({ ok: true });
  } catch (e) { return unavailable(e); }
}
