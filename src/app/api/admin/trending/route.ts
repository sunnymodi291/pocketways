import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { staffId } from "@/lib/admin";
import { aiConfigured } from "@/lib/ai";
import { suggestTrending, type Trend } from "@/lib/ai-draft";
import { ensureCatalog } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const KEY = "trending:ideas";
interface Saved { trends: Trend[]; suggested: number; at: number }

async function saved(): Promise<Saved | null> {
  try {
    const db = await getDb();
    const [r] = await db.select({ value: siteSettings.value }).from(siteSettings).where(eq(siteSettings.key, KEY)).limit(1);
    // the database driver hands back either the JSON text or the object it already parsed
    const v = r ? ((typeof r.value === "string" ? JSON.parse(r.value) : r.value) as unknown as Saved) : null;
    return v && Array.isArray(v.trends) ? v : null;
  } catch { return null; }
}

/**
 * Destinations trending with Indian travellers that are not in the catalog yet. Admins only.
 * A plain GET only reads the last answer from the database, so opening the dashboard costs no AI tokens;
 * ?refresh=1 asks the AI again and saves the new answer for everyone.
 */
export async function GET(req: Request) {
  const who = await staffId();
  if (!who) return fail(404, "not found");
  if (!aiConfigured()) return ok({ configured: false, trends: [] });
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  const old = await saved();
  if (!refresh) return ok(old ? { configured: true, ...old } : { configured: true, trends: [], suggested: 0, at: null });
  const cat = await ensureCatalog();
  const res = await suggestTrending(cat.destinations);
  if ("error" in res) return old ? ok({ configured: true, ...old, stale: true }) : fail(502, res.error);
  const next: Saved = { trends: res.trends, suggested: res.suggested, at: Math.floor(Date.now() / 1000) };
  try {
    const db = await getDb();
    const value = JSON.stringify(next);
    await db.insert(siteSettings).values({ key: KEY, value, updated: next.at, updatedBy: String(who) }).onConflictDoUpdate({ target: siteSettings.key, set: { value, updated: next.at, updatedBy: String(who) } });
  } catch (e) { console.error("trending save", e); } // the answer still goes back; it just is not kept
  return ok({ configured: true, ...next });
}
