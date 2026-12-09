import { lt } from "drizzle-orm";
import { DbNotConfigured, getDb } from "@/db";
import { behaviorEvents, visitUsers } from "@/db/schema";
import { isBot } from "@/lib/bots";
import { LEGAL } from "@/lib/legal-config";
import { clientIp, fail, ok } from "@/lib/http";
import { cleanLabel, cleanPath } from "@/lib/journey";
import { allow, TOO_MANY } from "@/lib/rate-limit";
import { DEVICES, type Device } from "@/lib/source";

export const dynamic = "force-dynamic";
const cleanView = (v: unknown) => (typeof v === "string" && /^[a-z][a-z0-9-]{0,19}$/.test(v) ? v : null);
const cleanSel = (v: unknown) => (typeof v === "string" && v.length <= 200 && /^[A-Za-z0-9#_:.>() -]+$/.test(v) ? v : null);
const px = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(30000, Math.round(v))) : null);
const permille = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1000, Math.round(v))) : null);

/**
 * Takes a small batch of page views and clicks from a visit: the page (ids removed), the name of the control and the
 * seconds into the visit, with the random visit word. No address, no cookie, nothing typed.
 */
export async function POST(req: Request) {
  if (isBot(req.headers.get("user-agent"))) return ok({ logged: 0 }); // crawlers and scripts are not visitors
  if (!(await allow("behavior", clientIp(req), 90))) return fail(429, TOO_MANY);
  const text = await req.text().catch(() => "");
  if (!text || text.length > 6000) return fail(413, "too big");
  let b: { vid?: unknown; pid?: unknown; device?: unknown; ev?: unknown };
  try { b = JSON.parse(text); } catch { return fail(400, "bad json"); }
  if (typeof b.vid !== "string" || !/^[a-z0-9]{6,16}$/.test(b.vid) || !Array.isArray(b.ev)) return fail(400, "bad data");
  const pid = typeof b.pid === "string" && /^[a-z0-9]{8,24}$/.test(b.pid) ? b.pid : null;
  const device = DEVICES.includes(b.device as Device) ? (b.device as Device) : "unknown";
  const at = Math.floor(Date.now() / 1000);
  const rows = (b.ev as { k?: unknown; p?: unknown; l?: unknown; s?: unknown; x?: unknown; y?: unknown; sel?: unknown; rx?: unknown; ry?: unknown; v?: unknown }[]).slice(0, 25).flatMap((e) => {
    if ((e.k !== "v" && e.k !== "c" && e.k !== "d") || typeof e.p !== "string" || !e.p.startsWith("/") || e.p.startsWith("/admin")) return [];
    const secs = typeof e.s === "number" && Number.isFinite(e.s) ? Math.max(0, Math.min(86_400, Math.round(e.s))) : 0;
    return [{ at, vid: b.vid as string, k: e.k, path: cleanPath(e.p), label: e.k === "v" ? null : cleanLabel(e.l), secs, device, pid, x: e.k === "v" ? null : permille(e.x), y: e.k === "v" ? null : px(e.y), sel: e.k === "v" ? null : cleanSel(e.sel), rx: e.k === "v" ? null : permille(e.rx), ry: e.k === "v" ? null : permille(e.ry), view: e.k === "v" ? null : cleanView(e.v) }];
  });
  if (!rows.length) return ok({ logged: 0 });
  try {
    const db = await getDb();
    await db.insert(behaviorEvents).values(rows);
    // now and then, drop anything older than the retention period so the table cannot grow without limit
    if (Math.random() < 0.01) {
      const cut = at - LEGAL.visitRetentionDays * 86_400;
      await db.delete(behaviorEvents).where(lt(behaviorEvents.at, cut));
      await db.delete(visitUsers).where(lt(visitUsers.at, cut));
    }
    return ok({ logged: rows.length });
  } catch (e) {
    if (e instanceof DbNotConfigured) return fail(503, "database not configured");
    console.error("behavior", e);
    return fail(500, "server error");
  }
}
