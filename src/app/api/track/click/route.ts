import { z } from "zod";
import { DbNotConfigured, getDb } from "@/db";
import { affiliateClicks } from "@/db/schema";
import { clientIp, fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const id = z.string().regex(/^[a-z0-9-]{1,32}$/);
const body = z.object({
  kind: z.enum(["flight"]),
  dest: id,
  from: id,
  month: z.number().int().min(1).max(12).optional(),
  price: z.number().int().min(0).max(10_000_000).optional(),
  mock: z.boolean().optional(),
  ref: z.string().regex(/^\/[A-Za-z0-9/_-]{0,80}$/).optional(),
});

/**
 * Notes that someone pressed a booking link, so the admin can see how often. The page sends this just as the link
 * opens (a beacon), so it never slows the click down. Only the route and the fare are kept, nothing about the person.
 */
export async function POST(req: Request) {
  if (!(await allow("click", clientIp(req), 60))) return fail(429, TOO_MANY);
  const text = await req.text().catch(() => "");
  if (text.length > 1000) return fail(413, "too big");
  let parsed;
  try { parsed = body.safeParse(JSON.parse(text)); } catch { return fail(400, "bad json"); }
  if (!parsed.success) return fail(400, "bad data");
  const b = parsed.data;
  try {
    const db = await getDb();
    await db.insert(affiliateClicks).values({ at: Math.floor(Date.now() / 1000), kind: b.kind, dest: b.dest, origin: b.from, month: b.month ?? null, price: b.price ?? null, mock: !!b.mock, ref: b.ref ?? null });
    return ok({ logged: true });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("click", e);
    return fail(500, "server error");
  }
}
