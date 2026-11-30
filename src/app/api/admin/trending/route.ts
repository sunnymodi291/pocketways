import { adminId } from "@/lib/admin";
import { aiConfigured } from "@/lib/ai";
import { suggestTrending, type Trend } from "@/lib/ai-draft";
import { ensureCatalog } from "@/lib/catalog-server";
import { fail, ok } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TTL = 12 * 3600_000;
const g = globalThis as unknown as { __twtrend?: { key: string; at: number; list: Trend[]; suggested: number } };

/** Destinations trending with Indian travellers that are not in the catalog yet. Admins only. ?refresh=1 asks again. */
export async function GET(req: Request) {
  if (!(await adminId())) return fail(404, "not found");
  if (!aiConfigured()) return ok({ configured: false, trends: [] });
  const cat = await ensureCatalog();
  const key = cat.destinations.map((d) => d.id).sort().join(",");
  const refresh = new URL(req.url).searchParams.get("refresh") === "1";
  const hit = g.__twtrend;
  if (!refresh && hit && hit.key === key && Date.now() - hit.at < TTL) return ok({ configured: true, trends: hit.list, suggested: hit.suggested });
  const res = await suggestTrending(cat.destinations);
  if ("error" in res) return hit ? ok({ configured: true, trends: hit.list, suggested: hit.suggested, stale: true }) : fail(502, res.error);
  g.__twtrend = { key, at: Date.now(), list: res.trends, suggested: res.suggested };
  return ok({ configured: true, trends: res.trends, suggested: res.suggested });
}