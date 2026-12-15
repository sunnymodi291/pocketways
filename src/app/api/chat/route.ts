import { aiConfigured, groqCall } from "@/lib/ai";
import { logAi } from "@/lib/ai-log";
import { airports, buildPrompt, localReply, fareMonth, intentOf, mentioned, parseReply, plainLinks, resolveTrip, sanitizeMessages, type ChatLink, type ChatTrip } from "@/lib/chat";
import { MONTHS, defaultState, fmt } from "@/lib/engine";
import { getFare } from "@/lib/fares";
import { liveForecast } from "@/lib/forecast";
import { ensureCatalog } from "@/lib/catalog-server";
import { clientIp, fail, handle, ok, readJson } from "@/lib/http";
import { allow, allowLeft, peekLeft, TOO_MANY } from "@/lib/rate-limit";
import { featureOff } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Remembers answers to first questions for an hour, because many people ask the same ones (the starter questions
 * especially) and a repeat should not use up Groq's allowance. Live questions (weather, fares) are never kept.
 */
const CACHE_MS = 3600_000;
const cache = new Map<string, { at: number; value: unknown }>();
const cacheKey = (text: string, t: ChatTrip) => [text.toLowerCase().replace(/\s+/g, " ").trim(), t.from, t.days, t.month, t.budget, t.travelers].join("|");

const HOURLY = 15;
/** The browser add-on's pre-flight check. The CORS headers themselves come from next.config. */
export function OPTIONS() { return new Response(null, { status: 204 }); }
/** How many questions this person has left this hour, so the chat can show it. Uses none up. */
export async function GET(req: Request) {
  return ok({ left: await peekLeft("chat", clientIp(req), HOURLY, 3600), max: HOURLY });
}

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : undefined);

/**
 * The trip chat. Public, so it is limited per address and by a daily total that keeps the free AI allowance from running out.
 * Only the last few messages and the trip settings (city, days, month) are sent on, never anything that identifies the person.
 * The admin can switch it off in Settings.
 */
export async function POST(req: Request) {
  try {
    const b = (await readJson(req)) as { messages?: unknown; trip?: unknown };
    const msgs = sanitizeMessages(b.messages);
    if (!msgs.length || msgs[msgs.length - 1].role !== "user") return fail(400, "ask a question first");
    const last = msgs[msgs.length - 1].text;
    const quick = localReply(last); // greetings and thanks are answered on the spot, with no AI call and no use of the allowance
    const t = (b.trip && typeof b.trip === "object" ? b.trip : {}) as Record<string, unknown>;
    const trip: ChatTrip = { from: typeof t.from === "string" ? t.from.slice(0, 32) : undefined, days: num(t.days, 1, 15), month: num(t.month, 1, 12), budget: num(t.budget, 1000, 5_000_000), travelers: num(t.travelers, 1, 50) };

    // The database checks and the catalog load are independent, so they run side by side instead of one after the other.
    const [off, hour] = await Promise.all([featureOff("chat"), quick ? Promise.resolve({ ok: true, left: -1 }) : allowLeft("chat", clientIp(req), HOURLY, 3600), ensureCatalog()]);
    const hourOk = hour.ok, left = hour.left < 0 ? undefined : hour.left; // a greeting costs nothing, so it reports nothing
    if (off) return fail(off.status, off.error);
    if (quick) { void logAi({ source: "chat", note: "local", model: "none", ok: true, promptTokens: 0, completionTokens: 0, ms: 0, tried: 0 }); return ok({ reply: quick, places: [], filters: {} }); }
    if (!aiConfigured()) return fail(503, "The trip assistant is not set up yet");
    if (!hourOk) return fail(429, TOO_MANY);

    const first = msgs.length === 1;
    const key = cacheKey(msgs[0].text, trip);
    const hit = first ? cache.get(key) : undefined;
    if (hit && Date.now() - hit.at < CACHE_MS) {
      void logAi({ source: "chat", note: "cached", model: "none", ok: true, promptTokens: 0, completionTokens: 0, ms: 0, tried: 0 });
      return ok({ ...(hit.value as object), left });
    }

    // Live facts, fetched only when the question calls for them: this week's forecast, and the cheapest fare for a flight question.
    const eff = resolveTrip(msgs, trip);
    const want = intentOf(last);
    const focus = mentioned(msgs)[0];
    const month = eff.month ?? defaultState().month;
    const route = focus && want.flight ? airports(focus, eff.from ?? defaultState().from) : null;
    const [dayOk, forecast, fare] = await Promise.all([
      allow("chat-day", "all", 300, 86400),
      focus && want.weather ? liveForecast(focus) : "",
      route ? getFare(route.from, route.to, fareMonth(month)).catch(() => null) : null,
    ]);
    if (!dayOk) return fail(429, "The assistant has reached today's free limit. Please try again tomorrow");
    const found = fare && fare.status === "ok" && fare.data.found && !fare.data.mock && typeof fare.data.price === "number" && typeof fare.data.link === "string" && fare.data.link ? fare.data : null;
    const p = buildPrompt(msgs, trip, { forecast, fare: found ? `Live fare: cheapest return flight found for ${MONTHS[month - 1]} is about ${fmt(found.price as number)} per person (a live price that can change).` : "" });
    const r = await groqCall(p.system, p.user, { timeoutMs: 20_000, maxTokens: 500, fast: true, source: "chat", note: want.flight ? "fare" : want.weather ? "weather" : want.links ? "booking" : focus ? "place" : "general" });
    if (!("data" in r)) return fail(503, "The assistant is busy right now. Please try again in a minute");
    const reply = parseReply(r.data);
    if (!reply) return fail(502, "The assistant gave an unusable answer. Please ask again");
    // Buttons for the place being discussed: the affiliate "book this fare" link when a live fare was found, plus plain price-check links.
    const links: ChatLink[] = [];
    if (focus && want.links) {
      if (found) links.push({ label: `Book this fare · ${fmt(found.price as number)} return`, href: String(found.link), sponsored: true, kind: "flight", dest: focus.id, from: eff.from ?? defaultState().from, month, price: Math.round(found.price as number) });
      links.push(...plainLinks(focus, eff, last));
    }
    const out = { ...reply, links: links.slice(0, 6) };
    if (first && !want.weather && !want.links) {
      if (cache.size >= 300) cache.delete(cache.keys().next().value as string);
      cache.set(key, { at: Date.now(), value: out });
    }
    return ok({ ...out, left });
  } catch (e) { return handle(e); }
}
