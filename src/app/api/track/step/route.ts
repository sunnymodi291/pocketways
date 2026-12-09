import { DbNotConfigured, getDb } from "@/db";
import { funnelEvents } from "@/db/schema";
import { isBot } from "@/lib/bots";
import { clientIp, fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { DEVICES, SOURCE_OK, STEPS, type Device, type Step } from "@/lib/source";

export const dynamic = "force-dynamic";

/**
 * Notes one step of a visit (visited, opened a trip, saw a live fare, clicked Book) with where the visit came from.
 * Just the step, the source word and the time: no address, no cookie, no id that ties steps together.
 */
export async function POST(req: Request) {
  if (isBot(req.headers.get("user-agent"))) return ok({ logged: false });
  if (!(await allow("step", clientIp(req), 120))) return fail(429, TOO_MANY);
  const text = await req.text().catch(() => "");
  if (!text || text.length > 300) return fail(413, "too big");
  let b: { step?: unknown; source?: unknown; device?: unknown; secs?: unknown; vid?: unknown };
  try { b = JSON.parse(text); } catch { return fail(400, "bad json"); }
  if (typeof b.step !== "string" || !STEPS.includes(b.step as Step) || typeof b.source !== "string" || !SOURCE_OK.test(b.source)) return fail(400, "bad data");
  const device = DEVICES.includes(b.device as Device) ? (b.device as Device) : "unknown";
  const secs = typeof b.secs === "number" && Number.isFinite(b.secs) && b.step !== "visit" ? Math.max(0, Math.min(86_400, Math.round(b.secs))) : null;
  const vid = typeof b.vid === "string" && /^[a-z0-9]{6,16}$/.test(b.vid) ? b.vid : null;
  try {
    const db = await getDb();
    await db.insert(funnelEvents).values({ at: Math.floor(Date.now() / 1000), step: b.step, source: b.source, device, secs, vid });
    return ok({ logged: true });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("step", e);
    return fail(500, "server error");
  }
}
