import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetAiCache, groqCall, groqJson } from "@/lib/ai";
import { draftDestination, parseTrending, sanitizeDraft } from "@/lib/ai-draft";
import { TEST_DESTINATIONS } from "./fixtures/destinations";
import { destinationSchema } from "@/lib/destination-schema";
import { fromForm, toForm, type Item } from "@/components/admin/fields";
import { evaluate, guideState, itinerary } from "@/lib/engine";
import type { Destination } from "@/lib/types";

const vibeIds = ["beach", "mountains", "heritage"];
const good = {
  desc: "Boulders, temples and a river ride in the old Vijayanagara capital.",
  tags: ["heritage", "Beach", "party"], for: ["friends", "Solo", "pets"], clim: "plain",
  stay: 1180, food: 520, local: 800, act: 300, rail: 13, air: null, iata: "hbx", rating: 4.9,
  hl: ["Virupaksha Temple", "Vittala Temple and the stone chariot", "Hemakuta Hill sunset", "Coracle ride on the Tungabhadra"],
  eat: ["Jolada rotti meals", "Mirchi bajji", "Egg bhurji", "Filter coffee"],
  tips: ["Rent a bicycle or scooter", "Start early; it gets hot"], skip: ["Unlicensed guides"], near: "Anegundi (30 min)",
  kids: true, easy: "yes", offbeat: true,
};

describe("AI draft cleaning", () => {
  it("keeps good values, rounds costs, and drops anything invalid", () => {
    const { fill } = sanitizeDraft(good, { vibeIds, intl: false });
    expect(fill.tags).toEqual(["heritage", "beach"]); // only known vibes, lower case
    expect(fill.for).toEqual(["friends", "solo"]);
    expect(fill.stay).toBe("1200"); // nearest 50
    expect(fill.rating).toBe("4.9");
    expect(fill.rail).toBe("13");
    expect(fill.air).toBe(""); // null = no flight option
    expect(fill.iata).toBe("HBX");
    expect(fill.kids).toBe(true);
    expect(fill.easy).toBeUndefined(); // only a real true counts
    expect(fill.visa).toBeUndefined(); // not abroad
  });

  it("clamps silly numbers and ignores junk", () => {
    const { fill } = sanitizeDraft({ stay: 9_999_999, food: -5, rating: 9, clim: "swamp", hl: "not a list", iata: "TOOLONG" }, { vibeIds, intl: false });
    expect(Number(fill.stay)).toBeLessThanOrEqual(15000);
    expect(Number(fill.food)).toBeGreaterThanOrEqual(100);
    expect(fill.rating).toBe("5");
    expect(fill.clim).toBeUndefined();
    expect(fill.hl).toBeUndefined();
    expect(fill.iata).toBeUndefined();
  });

  it("warns when there is too little for a day-by-day plan", () => {
    const { notes } = sanitizeDraft({ hl: ["One"], eat: ["A", "B"] }, { vibeIds, intl: false });
    expect(notes.join(" ")).toMatch(/highlights/);
    expect(notes.join(" ")).toMatch(/dishes/);
  });

  it("allows abroad costs and visa notes only for places abroad", () => {
    const { fill } = sanitizeDraft({ stay: 9000, visaEasy: true, visa: "e-visa online" }, { vibeIds, intl: true });
    expect(fill.stay).toBe("9000");
    expect(fill.visaEasy).toBe(true);
    expect(fill.visa).toBe("e-visa online");
  });

  it("a drafted destination gets a full day-by-day plan with veg and non-veg meals, and a cost", () => {
    const base = TEST_DESTINATIONS[0] as unknown as Item;
    const { fill } = sanitizeDraft(good, { vibeIds, intl: false });
    const d = fromForm("destination", { ...toForm("destination", { ...base, id: "hampi", name: "Hampi" }), ...fill }) as unknown as Destination;
    const st = guideState({ from: "delhi", days: 4, month: 12 });
    const ev = evaluate(st, d);
    expect(ev.cost.total).toBeGreaterThan(0);
    const plan = itinerary(st, ev);
    expect(plan).toHaveLength(4);
    for (const day of plan) expect(day.slots.length).toBeGreaterThan(2);
    const meals = plan.flatMap((p) => p.slots).filter((s) => s.meal);
    expect(meals.length).toBeGreaterThan(0);
    for (const m of meals) { expect(m.meal!.veg.length).toBeGreaterThan(0); expect(m.meal!.nonveg.length).toBeGreaterThan(0); }
    expect(JSON.stringify(plan)).toContain("Virupaksha Temple");
  });

  it("a cleaned draft turns into an item the server accepts", () => {
    const base = TEST_DESTINATIONS[0] as unknown as Item;
    const { fill } = sanitizeDraft(good, { vibeIds, intl: false });
    const form = { ...toForm("destination", { ...base, id: "hampi", name: "Hampi" }), ...fill };
    expect(destinationSchema.safeParse(fromForm("destination", form)).success).toBe(true);
  });
});

describe("trending suggestions", () => {
  const existing = [{ id: "goa", name: "Goa" }, { id: "srilanka", name: "Sri Lanka" }];
  it("drops places we already have, duplicates and malformed rows", () => {
    const out = parseTrending({ destinations: [
      { name: "Goa", region: "Goa", countryCode: "in", why: "x", season: "Nov-Feb" },
      { name: "sri-lanka" },
      { name: "Gokarna", region: "Karnataka", countryCode: "in", why: "Quiet beaches", season: "Oct-Mar" },
      { name: "Gokarna" },
      { region: "no name" },
      "junk",
    ] }, existing);
    expect(out).toEqual([{ name: "Gokarna", region: "Karnataka", countryCode: "IN", why: "Quiet beaches", season: "Oct-Mar" }]);
  });
  it("copes with nonsense", () => {
    expect(parseTrending(null, existing)).toEqual([]);
    expect(parseTrending({ destinations: "nope" }, existing)).toEqual([]);
  });
});

describe("talking to the AI", () => {
  const oldKey = process.env.GROQ_API_KEY, oldModel = process.env.GROQ_MODEL;
  beforeEach(() => { vi.restoreAllMocks(); _resetAiCache(); delete process.env.GROQ_MODEL; process.env.GROQ_API_KEY = "test-key"; });
  afterEach(() => { process.env.GROQ_API_KEY = oldKey; process.env.GROQ_MODEL = oldModel; vi.unstubAllGlobals(); });

  const chat = (content: unknown) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] }) });
  const fail = (status: number, message = "") => ({ ok: false, status, json: async () => ({ error: { message } }) });
  const models = (ids: string[]) => ({ ok: true, status: 200, json: async () => ({ data: ids.map((id) => ({ id, active: true })) }) });
  /** A fake Groq: the models list, and a chat answer decided per model. */
  const fake = (ids: string[], answer: (model: string, body: Record<string, unknown>) => unknown) => {
    const f = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/models")) return models(ids);
      const body = JSON.parse(String(init?.body));
      return answer(body.model, body);
    });
    vi.stubGlobal("fetch", f);
    return f;
  };
  const chatCalls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.filter((c) => String(c[0]).endsWith("/chat/completions")).map((c) => JSON.parse(String((c[1] as RequestInit).body)));

  it("does nothing without a key", async () => {
    delete process.env.GROQ_API_KEY;
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await groqJson("s", "u")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("sends the key and returns the parsed JSON", async () => {
    const f = fake(["llama-3.3-70b-versatile"], () => chat(good));
    const out = await draftDestination({ name: "Hampi", state: "Karnataka", intl: false }, { vibeIds });
    expect("fill" in out && out.fill.near).toBe("Anegundi (30 min)");
    const call = f.mock.calls.find((c) => String(c[0]).includes("chat/completions"))!;
    expect(String(call[0])).toContain("api.groq.com");
    expect((call[1] as RequestInit).headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(chatCalls(f)[0].response_format).toEqual({ type: "json_object" });
  });

  it("uses the models the key can actually use, best first, and skips the ones that are not chat models", async () => {
    const f = fake(["whisper-large-v3", "meta-llama/llama-guard-4-12b", "llama-3.1-8b-instant", "some/brand-new-70b"], () => chat({ ok: true }));
    await groqCall("s", "u");
    expect(chatCalls(f)[0].model).toBe("some/brand-new-70b");
  });

  it("moves on to the next model when one is not available, and says what it tried when none work", async () => {
    const f = fake(["a-70b", "b-8b"], () => fail(404, "The model does not exist"));
    const r = await groqCall("s", "u");
    expect(chatCalls(f).map((c) => c.model)).toEqual(["a-70b", "b-8b"]);
    expect(r).toEqual({ error: expect.stringMatching(/Models tried: a-70b, b-8b.*GROQ_MODEL/) });
    fake(["a-70b", "b-8b"], (m) => (m === "a-70b" ? fail(404, "gone") : chat({ ok: 1 })));
    _resetAiCache();
    expect(await groqCall("s", "u")).toEqual({ data: { ok: 1 } });
  });

  it("puts the configured model first", async () => {
    process.env.GROQ_MODEL = "my-model";
    const f = fake(["a-70b"], () => chat({ ok: true }));
    await groqCall("s", "u");
    expect(chatCalls(f)[0].model).toBe("my-model");
  });

  it("falls back to well-known model names when the list cannot be read", async () => {
    const f = vi.fn(async (url: string) => (String(url).endsWith("/models") ? { ok: false, status: 500, json: async () => ({}) } : chat({ ok: true })));
    vi.stubGlobal("fetch", f);
    expect(await groqCall("s", "u")).toEqual({ data: { ok: true } });
  });

  it("retries without JSON mode for a model that does not support it, and reads JSON out of wrapped text", async () => {
    const f = fake(["a-70b"], (_m, body) => (body.response_format ? fail(400, "response_format json_object is not supported") : chat("Here you go:\n```json\n{\"x\":2}\n```")));
    expect(await groqCall("s", "u")).toEqual({ data: { x: 2 } });
    expect(chatCalls(f).map((c) => Boolean(c.response_format))).toEqual([true, false]);
  });

  it("says why for a bad key, without trying other models", async () => {
    const f = fake(["a-70b", "b-8b"], () => fail(401));
    expect(await groqCall("s", "u")).toEqual({ error: expect.stringMatching(/rejected the API key/) });
    expect(chatCalls(f)).toHaveLength(1);
  });

  it("moves to the next model when one has hit its rate limit, and says so when all have", async () => {
    const out = fake(["a-70b", "b-8b"], (model) => (model === "a-70b" ? fail(429) : chat({ ok: true })));
    expect(await groqCall("s", "u")).toEqual({ data: { ok: true } });
    expect(chatCalls(out).map((c) => c.model)).toEqual(["a-70b", "b-8b"]);
    fake(["a-70b"], () => fail(429));
    expect(await groqCall("s", "u")).toEqual({ error: expect.stringMatching(/rate limit/) });
  });

  it("returns null for the JSON-only helper when nothing works", async () => {
    fake(["a-70b"], () => chat("sorry, no"));
    expect(await groqJson("s", "u")).toBeNull();
  });
});