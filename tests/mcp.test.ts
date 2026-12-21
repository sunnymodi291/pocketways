import { describe, expect, it } from "vitest";
import { del, get, options, post, type Deps } from "@/lib/mcp/http";
import { handleBody, handleMessage, PROTOCOL_VERSIONS, type Ctx } from "@/lib/mcp/protocol";
import { check } from "@/lib/mcp/schema";
import { REGISTRY } from "@/lib/mcp/server";
import { destination, month, moods, origin } from "@/lib/mcp/resolve";

const ctx: Ctx = { site: "https://example.test", now: () => new Date("2026-12-16T06:00:00Z"), holidays: async () => [] };
const call = (name: string, args: unknown = {}) => handleMessage(REGISTRY, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, ctx).then((r) => r!.result as { isError?: boolean; content: { type: string; text: string }[]; structuredContent?: Record<string, any> });
const rpc = (method: string, params?: unknown) => handleMessage(REGISTRY, { jsonrpc: "2.0", id: 1, method, params }, ctx);

describe("protocol", () => {
  it("negotiates the version and describes itself", async () => {
    const r = (await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } }))!.result as any;
    expect(r.protocolVersion).toBe("2025-03-26");
    expect(r.serverInfo.name).toBe("pocketways");
    expect(r.capabilities.tools).toBeDefined();
    expect(r.instructions).toContain("search_trips");
    const odd = (await rpc("initialize", { protocolVersion: "1999-01-01" }))!.result as any;
    expect(odd.protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
  });
  it("answers ping, ignores notifications, rejects unknown methods", async () => {
    expect((await rpc("ping"))!.result).toEqual({});
    expect(await handleMessage(REGISTRY, { jsonrpc: "2.0", method: "notifications/initialized" }, ctx)).toBeNull();
    expect((await rpc("nope"))!.error!.code).toBe(-32601);
    expect((await handleMessage(REGISTRY, { id: 1, method: "ping" }, ctx))!.error!.code).toBe(-32600);
  });
  it("handles batches and refuses empty or huge ones", async () => {
    const out = (await handleBody(REGISTRY, [{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }, { jsonrpc: "2.0", id: 2, method: "ping" }], ctx)) as any[];
    expect(out.map((x) => x.id)).toEqual([1, 2]);
    expect(((await handleBody(REGISTRY, [], ctx)) as any).error.code).toBe(-32600);
    expect(((await handleBody(REGISTRY, Array.from({ length: 21 }, (_, i) => ({ jsonrpc: "2.0", id: i, method: "ping" })), ctx)) as any).error).toBeDefined();
  });
  it("lists tools with schemas and read-only hints", async () => {
    const r = (await rpc("tools/list"))!.result as any;
    const names = r.tools.map((t: any) => t.name);
    expect(names).toEqual(expect.arrayContaining(["search_trips", "get_destination", "estimate_trip_cost", "compare_destinations", "build_itinerary", "plan_multi_city", "find_long_weekends", "best_time_to_visit", "plan_group_meetup", "packing_list", "list_catalog"]));
    for (const t of r.tools) {
      expect(t.inputSchema.type).toBe("object");
      expect(t.description.length).toBeGreaterThan(40);
      expect(t.annotations.readOnlyHint).toBe(true);
    }
    expect(new Set(names).size).toBe(names.length);
  });
  it("pages with a cursor and rejects a bad one", async () => {
    expect(((await rpc("tools/list", { cursor: "!!" }))!.error as any).code).toBe(-32602);
  });
});

describe("schema checks", () => {
  const s = { type: "object", properties: { n: { type: "integer", minimum: 1, maximum: 5, default: 2 }, m: { type: "array", items: { type: "string" }, maxItems: 2 }, k: { type: "string", enum: ["a", "b"] }, b: { type: "boolean" } }, required: ["k"] } as const;
  it("fills defaults, accepts numbers sent as text and drops unknown keys", () => {
    const r = check(s, { k: "A", n: "3", b: "true", extra: 1, m: "x, y" });
    expect(r.errors).toEqual([]);
    expect(r.value).toEqual({ n: 3, k: "a", b: true, m: ["x", "y"] });
    expect(check(s, { k: "a" }).value).toMatchObject({ n: 2 });
  });
  it("explains problems in words", () => {
    const r = check(s, { n: 9, m: ["a", "b", "c"] });
    expect(r.errors.join(" ")).toContain("at most 5");
    expect(r.errors.join(" ")).toContain("at most 2 items");
    expect(r.errors.join(" ")).toContain("\"k\" is required");
  });
});

describe("resolving names", () => {
  it("forgives spelling, aliases and months", () => {
    expect(origin("Bangalore").id).toBe("bengaluru");
    expect(origin("delhi").id).toBe("delhi");
    expect(destination("goaa").id).toBe("goa");
    expect(destination("manli").id).toBe("manali");
    expect(month("dec", 1)).toBe(12);
    expect(month("December", 1)).toBe(12);
    expect(month(undefined, 7)).toBe(7);
    expect(moods(["Beaches", "mountains"])).toEqual(["beach", "mountains"]);
  });
  it("fails with a helpful message", () => {
    expect(() => origin("Atlantis")).toThrow(/not a starting city/);
    expect(() => destination("zzzz")).toThrow(/list_catalog/);
    expect(() => month("smarch", 1)).toThrow(/not a month/);
    expect(() => moods(["camping"])).toThrow(/Available moods/);
  });
});

describe("tools", () => {
  it("search_trips ranks places and returns links", async () => {
    const r = await call("search_trips", { from: "Mumbai", budget_per_person: 30000, days: 4, month: "December", moods: ["beach"] });
    expect(r.isError).toBeFalsy();
    const t = r.structuredContent!.trips;
    expect(t[0].id).toBe("goa");
    expect(t[0].cost_per_person.total).toBeGreaterThan(0);
    expect(t[0].link).toContain("https://example.test/#from=mumbai");
    expect(t[0].link).toContain("trip=goa");
    expect(r.content[0].text).toContain("Goa");
  });
  it("search_trips says why nothing fits", async () => {
    const r = await call("search_trips", { budget_per_person: 1500, days: 3 });
    expect(r.isError).toBeFalsy();
    expect(r.structuredContent!.trips).toEqual([]);
    expect(r.content[0].text).toMatch(/Nothing fits/);
  });
  it("group cost per person is below solo (shared rooms) and the group total is that times people", async () => {
    const solo = (await call("estimate_trip_cost", { destination: "goa", travelers: 1, stay: "mid" })).structuredContent!;
    const four = (await call("estimate_trip_cost", { destination: "goa", travelers: 4, group: "friends", stay: "mid" })).structuredContent!;
    expect(four.cost_per_person.total).toBeLessThan(solo.cost_per_person.total);
    expect(Math.abs(four.cost_for_group - four.cost_per_person.total * 4)).toBeLessThanOrEqual(4);
  });
  it("estimate_trip_cost breaks the cost down and compares stay styles", async () => {
    const r = (await call("estimate_trip_cost", { destination: "Goa", from: "delhi", budget_per_person: 40000, days: 5, month: 12 })).structuredContent!;
    const c = r.cost_per_person;
    expect(Math.abs(c.travel + c.stay + c.food + c.local_transport + c.activities + c.extras - c.total)).toBeLessThanOrEqual(3);
    expect(r.travel_options.length).toBeGreaterThan(0);
    expect(r.stay_styles.map((s: any) => s.stay)).toEqual(["hostel", "budget", "mid", "luxury"]);
    expect(r.stay_styles[0].cost_per_person).toBeLessThan(r.stay_styles[3].cost_per_person);
  });
  it("get_destination has facts and a 12 month table", async () => {
    const r = (await call("get_destination", { destination: "manali", month: "dec" })).structuredContent!;
    expect(r.months).toHaveLength(12);
    expect(r.selected_month.month).toBe("December");
    expect(r.highlights.length).toBeGreaterThan(0);
  });
  it("compare_destinations needs two and gives a verdict", async () => {
    const r = (await call("compare_destinations", { destinations: ["goa", "manali"], from: "delhi", month: "dec" })).structuredContent!;
    expect(r.places).toHaveLength(2);
    expect(["Goa", "Manali"]).toContain(r.verdict.cheapest);
    const bad = await call("compare_destinations", { destinations: ["goa"] });
    expect(bad.isError).toBe(true);
  });
  it("build_itinerary has a plan for every day and honours diet", async () => {
    const r = (await call("build_itinerary", { destination: "goa", days: 3, diet: "veg" })).structuredContent!;
    expect(r.days).toHaveLength(3);
    const meals = r.days.flatMap((d: any) => d.schedule.filter((s: any) => s.kind === "meal"));
    expect(meals.length).toBeGreaterThan(0);
    expect(meals.every((m: any) => m.veg && !m.nonveg)).toBe(true);
  });
  it("plan_multi_city plans a route and can reorder it", async () => {
    const r = (await call("plan_multi_city", { from: "delhi", stops: [{ destination: "manali", days: 2 }, { destination: "shimla", days: 2 }], optimise_order: true })).structuredContent!;
    expect(r.stops).toHaveLength(2);
    expect(r.total_days).toBe(4);
    expect(r.cost_per_person.total).toBeGreaterThan(0);
    expect(r.days.length).toBe(4);
  });
  it("best_time_to_visit covers the year and recommends", async () => {
    const r = (await call("best_time_to_visit", { destination: "goa", from: "mumbai" })).structuredContent!;
    expect(r.months).toHaveLength(12);
    expect(r.recommendation.best_months).toContain("December");
    expect(r.recommendation.months_to_avoid).toContain("July");
  });
  it("find_long_weekends lists breaks after today, with suggestions", async () => {
    const r = (await call("find_long_weekends", { from: "delhi", budget_per_person: 20000, limit: 3 })).structuredContent!;
    expect(r.today).toBe("2026-12-16");
    expect(r.breaks.length).toBeGreaterThan(0);
    for (const b of r.breaks) { expect(b.start >= "2026-12-16" || b.end >= "2026-12-16").toBe(true); expect(b.days_off).toBeGreaterThanOrEqual(3); }
    expect(r.breaks.some((b: any) => b.suggested_trips?.length)).toBe(true);
    const plain = (await call("find_long_weekends", { suggest_trips: false, limit: 2 })).structuredContent!;
    expect(plain.breaks[0].suggested_trips).toBeUndefined();
  });
  it("plan_group_meetup ranks places for people in different cities", async () => {
    const r = (await call("plan_group_meetup", { days: 4, month: "dec", people: [{ name: "Asha", from: "delhi", budget_per_person: 30000 }, { name: "Ravi", from: "mumbai", budget_per_person: 30000 }] })).structuredContent!;
    expect(r.places.length).toBeGreaterThan(0);
    expect(r.places[0].per_person.map((p: any) => p.name)).toEqual(["Asha", "Ravi"]);
  });
  it("packing_list returns groups of items", async () => {
    const r = (await call("packing_list", { destination: "manali", month: "dec", days: 4 })).structuredContent!;
    expect(r.groups.length).toBeGreaterThan(0);
    expect(r.groups[0].items.length).toBeGreaterThan(0);
  });
  it("list_catalog lists moods, cities and filtered places", async () => {
    expect((await call("list_catalog", { kind: "origins" })).structuredContent!.items.map((x: any) => x.id)).toContain("delhi");
    expect((await call("list_catalog", { kind: "moods" })).structuredContent!.items.map((x: any) => x.id)).toContain("beach");
    const beach = (await call("list_catalog", { mood: "beach" })).structuredContent!;
    expect(beach.items.every((x: any) => x.moods.includes("beach"))).toBe(true);
  });
  it("returns a readable error, not a protocol error, for bad input", async () => {
    const r = await call("search_trips", { from: "Atlantis" });
    expect(r.isError).toBe(true);
    expect(r.content[0].text).toMatch(/not a starting city/);
    const bad = await call("search_trips", { days: 99 });
    expect(bad.isError).toBe(true);
    expect(bad.content[0].text).toMatch(/at most 15/);
    expect((await rpc("tools/call", { name: "nope" }))!.error!.code).toBe(-32602);
  });
});

describe("resources, prompts and completion", () => {
  it("lists and reads resources", async () => {
    const l = (await rpc("resources/list"))!.result as any;
    expect(l.resources.map((r: any) => r.uri)).toEqual(expect.arrayContaining(["pocketways://catalog/origins", "pocketways://destination/goa"]));
    const t = (await rpc("resources/templates/list"))!.result as any;
    expect(t.resourceTemplates[0].uriTemplate).toBe("pocketways://destination/{id}");
    const read = (await rpc("resources/read", { uri: "pocketways://destination/goa" }))!.result as any;
    expect(read.contents[0].mimeType).toBe("text/markdown");
    expect(read.contents[0].text).toContain("# Goa");
    const hol = (await rpc("resources/read", { uri: "pocketways://holidays/upcoming" }))!.result as any;
    expect(Array.isArray(JSON.parse(hol.contents[0].text))).toBe(true);
    expect((await rpc("resources/read", { uri: "pocketways://destination/nowhere" }))!.error!.code).toBe(-32002);
    expect((await rpc("resources/read", { uri: "https://x" }))!.error!.code).toBe(-32002);
  });
  it("lists and fills prompts", async () => {
    const l = (await rpc("prompts/list"))!.result as any;
    expect(l.prompts.map((p: any) => p.name)).toContain("plan_weekend_getaway");
    const g = (await rpc("prompts/get", { name: "plan_weekend_getaway", arguments: { from: "Delhi", budget_per_person: "15000", month: "March" } }))!.result as any;
    expect(g.messages[0].content.text).toContain("Delhi");
    expect(g.messages[0].content.text).toContain("search_trips");
    expect((await rpc("prompts/get", { name: "plan_weekend_getaway", arguments: {} }))!.error!.message).toMatch(/Missing required/);
  });
  it("completes prompt and resource arguments", async () => {
    const c = (await rpc("completion/complete", { ref: { type: "ref/prompt", name: "plan_weekend_getaway" }, argument: { name: "from", value: "de" } }))!.result as any;
    expect(c.completion.values).toContain("Delhi");
    const r = (await rpc("completion/complete", { ref: { type: "ref/resource", uri: "pocketways://destination/{id}" }, argument: { name: "id", value: "ma" } }))!.result as any;
    expect(r.completion.values).toEqual(["manali"]);
  });
});

describe("http transport", () => {
  const deps = (over: Partial<Deps> = {}): Deps => ({ registry: REGISTRY, ctx, ready: async () => {}, allow: async () => true, ...over });
  const req = (body: string, headers: Record<string, string> = {}) => new Request("https://example.test/api/mcp", { method: "POST", body, headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers } });
  const init = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });

  it("answers JSON-RPC with CORS and the negotiated version", async () => {
    const r = await post(req(init), deps());
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe("*");
    expect(r.headers.get("mcp-protocol-version")).toBe("2025-06-18");
    expect((await r.json()).result.serverInfo.name).toBe("pocketways");
  });
  it("accepts notifications with 202 and no body", async () => {
    const r = await post(req(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })), deps());
    expect(r.status).toBe(202);
    expect(await r.text()).toBe("");
  });
  it("uses an event stream when the client only accepts one", async () => {
    const r = await post(req(init, { accept: "text/event-stream" }), deps());
    expect(r.headers.get("content-type")).toBe("text/event-stream");
    expect(await r.text()).toMatch(/^event: message\ndata: \{.*\}\n\n$/);
  });
  it("rejects bad input with the right status", async () => {
    expect((await post(req("{nope"), deps())).status).toBe(400);
    expect((await post(req(init, { "content-type": "text/plain" }), deps())).status).toBe(415);
    expect((await post(req(init, { "mcp-protocol-version": "1999-01-01" }), deps())).status).toBe(400);
    expect((await post(req("x".repeat(70_000)), deps())).status).toBe(413);
    expect((await post(req(init), deps({ allow: async () => false }))).status).toBe(429);
    expect((await post(req(init), deps({ ready: async () => { throw new Error("db"); } }))).status).toBe(503);
  });
  it("GET sends browsers to the setup page and others get 405; OPTIONS answers pre-flight", async () => {
    const html = get(new Request("https://example.test/api/mcp", { headers: { accept: "text/html" } }), "https://example.test");
    expect(html.status).toBe(302);
    expect(html.headers.get("location")).toBe("https://example.test/mcp");
    expect(get(new Request("https://example.test/api/mcp", { headers: { accept: "text/event-stream" } }), "https://example.test").status).toBe(405);
    expect(del().status).toBe(405);
    const o = options();
    expect(o.status).toBe(204);
    expect(o.headers.get("access-control-allow-headers")).toContain("Mcp-Protocol-Version");
  });
});

describe("usage counting", () => {
  const names = REGISTRY.tools.map((t) => t.name);
  it("groups apps into a fixed set of names", async () => {
    const { appGroup } = await import("@/lib/mcp/usage");
    expect(appGroup("claude-ai")).toBe("Claude");
    expect(appGroup("Visual Studio Code")).toBe("VS Code");
    expect(appGroup("cursor-vscode")).toBe("Cursor");
    expect(appGroup("some-random-thing")).toBe("Other");
    expect(appGroup(undefined)).toBe("Other");
  });
  it("counts calls, failures and the connecting app, and ignores unknown tools", async () => {
    const { eventsOf } = await import("@/lib/mcp/usage");
    const body = [
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { clientInfo: { name: "Cursor" } } },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "search_trips", arguments: {} } },
      { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_trips", arguments: {} } },
      { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "made_up_tool", arguments: {} } },
    ];
    const out = [
      { jsonrpc: "2.0", id: 2, result: { content: [] } },
      { jsonrpc: "2.0", id: 3, result: { isError: true, content: [] } },
      { jsonrpc: "2.0", id: 4, error: { code: -32602, message: "x" } },
    ];
    expect(eventsOf(body, out, names)).toEqual([
      { kind: "app", name: "Cursor" },
      { kind: "call", name: "search_trips" },
      { kind: "call", name: "search_trips" },
      { kind: "fail", name: "search_trips" },
    ]);
  });
  it("tells the recorder what happened, and an error in it never breaks the answer", async () => {
    const seen: unknown[] = [];
    const call = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_catalog", arguments: {} } });
    const mk = () => new Request("http://x/api/mcp", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: call });
    const base: Deps = { registry: REGISTRY, ctx, ready: async () => {}, allow: async () => true };
    expect((await post(mk(), { ...base, record: (e) => seen.push(e) })).status).toBe(200);
    expect(seen).toEqual([[{ kind: "call", name: "list_catalog" }]]);
    expect((await post(mk(), { ...base, record: () => { throw new Error("db down"); } })).status).toBe(200);
  });
});
