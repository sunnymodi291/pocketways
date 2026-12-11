import { aiConfigured, groqCall } from "@/lib/ai";
import { cleanFilters, type Ctx } from "@/lib/assist";
import { ORIGINS, VIBES } from "@/lib/catalog-store";
import { ensureCatalog } from "@/lib/catalog-server";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Helps read a trip sentence the browser's own rules could not. Public, so it is limited: per address, and a daily total that
 * keeps the free AI allowance from running out. Only the sentence is sent to the AI, never anything about the person.
 * Without an AI key (or when its limit is hit) it says so, and the app falls back to the plain search.
 */
export async function POST(req: Request) {
  try {
    const b = (await readJson(req)) as { q?: unknown };
    const q = typeof b.q === "string" ? [...b.q].filter((c) => c >= " " && c !== "\u007f").join("").trim().slice(0, 200) : "";
    if (q.length < 3) return fail(400, "write a few words about the trip");
    if (!aiConfigured()) return ok({ filters: {}, ai: false });
    if (!(await allow("assist", clientIp(req), 20, 3600))) return fail(429, TOO_MANY);
    if (!(await allow("assist-day", "all", 400, 86400))) return ok({ filters: {}, ai: false }); // the day's free allowance is used up
    await ensureCatalog();
    const ctx: Ctx = { origins: ORIGINS.map((o) => ({ id: o.id, name: o.name })), vibes: VIBES.map((v) => ({ id: v.id, label: v.label })) };
    const system = `You read a trip request from an Indian traveller and answer with JSON filters only. Leave out any key you are not sure of; never guess.
Keys: "from" (one of these city ids: ${ctx.origins.map((o) => o.id).join(", ")}), "budget" (rupees, a number), "budgetMode" ("pp" per person or "total"), "days" (1-15), "travelers" (1-50), "month" (1-12), "group" (friends, couple, family or solo), "vibes" (array, only from: ${ctx.vibes.map((v) => v.id).join(", ")}), "transport" (flight, train, bus or car), "maxTravel" (most hours of travel), "scope" (india, intl or all), "stay" (hostel, budget, mid or luxury), "kids", "seniors", "offbeat" (true only if asked). Today is ${new Date().toISOString().slice(0, 10)}.`;
    const r = await groqCall(system, q, { timeoutMs: 8000, maxTokens: 300, source: "assist" });
    return ok({ filters: "data" in r ? cleanFilters(r.data, ctx) : {}, ai: "data" in r });
  } catch (e) { return handle(e); }
}
