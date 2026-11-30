import { adminId } from "@/lib/admin";
import { aiConfigured } from "@/lib/ai";
import { suggestTrending, type Trend } from "@/lib/ai-draft";
import { ensureCatalog } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 40;

const TTL = 12 * 3600_000;
const g = globalThis as unknown as { __twtrend?: { key: string; at: number; list: Trend[] } };

/** Destinations trending with Indian travellers that are not in the catalog yet. Admins only. ?refresh=1 asks again. */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  if (!aiConfigured()) return ok({ configured: false, trends: [] });
  const cat = await ensureCatalog();
  const key = cat.destinations.map((d) => d.id).sort().join(",");
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  const hit = g.__twtrend;
  if (!refresh && hit && hit.key === key && Date.now() - hit.at < TTL) return ok({ configured: true, trends: hit.list });
  const list = await suggestTrending(cat.destinations);
  if (!list) return hit ? ok({ configured: true, trends: hit.list, stale: true }) : fail(502, "The AI did not answer. Try again in a moment.");
  g.__twtrend = { key, at: Date.now(), list };
  return ok({ configured: true, trends: list });
}