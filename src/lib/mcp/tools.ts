import { DESTINATIONS, ORIGINS, VIBES } from "../catalog-store";
import { computeResults, evaluate, fmt, hrsLabel, itinerary, MONTHS, weather, type Mode, type Result, type TripState } from "../engine";
import { rankMeet } from "../group-cost";
import { breakName, bestFirst, crowdOf, leaveWindows, upcomingBreaks, ymd, type Break } from "../holidays";
import { optimiseOrder, planMulti, MAX_STOPS, MAX_STOP_DAYS, type Leg } from "../multicity";
import { packingList } from "../packing";
import type { Destination, Tier } from "../types";
import type { Block, Ctx, Tool, ToolResult } from "./protocol";
import { ToolFail } from "./protocol";
import { destination, destinations, month as monthOf, moods, origin, siteLink, TRIP_PROPS, tripState, type TripArgs } from "./resolve";
import type { Schema } from "./schema";

// ---------- small helpers ----------
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dstr = (d: Date) => `${DAY[d.getDay()]} ${d.getDate()} ${SHORT[d.getMonth()]}`;
const r0 = (n: number) => Math.round(n);
const clean = (m: string) => m.replace(/^@[\w-]+\s*/, "");
const originName = (id: string) => ORIGINS.find((o) => o.id === id)?.name ?? id;
/** today in India, whatever the server's clock zone is */
const istToday = (ctx: Ctx) => { const t = new Date(ctx.now().getTime() + 19_800_000); return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()); };
const text = (t: string): Block[] => [{ type: "text", text: t }];
const done = (t: string, structured: Record<string, unknown>): ToolResult => ({ content: text(t), structuredContent: structured });
const modeWord = (m: string) => (m === "car" ? "road trip" : m);
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const WEB = { ...RO, openWorldHint: true } as const; // reads the public holiday calendar

function costBlock(r: Result) {
  const c = r.cost;
  return { travel: r0(c.travel), stay: r0(c.stay), food: r0(c.food), local_transport: r0(c.local), activities: r0(c.act), extras: r0(c.misc), total: r0(c.total) };
}
function travelBlock(r: Result) {
  const m = r.mode;
  return m ? { mode: m.mode, name: m.name, hours: Math.round(m.hrs * 10) / 10, label: `${hrsLabel(m.hrs)} by ${modeWord(m.mode)}`, round_trip_cost_per_person: r0(m.cost), note: m.note } : null;
}
function row(r: Result, st: TripState, ctx: Ctx, rank?: number) {
  return {
    ...(rank ? { rank } : {}),
    id: r.d.id, name: r.d.name, state: r.d.state, ...(r.d.country ? { country: r.d.country } : {}),
    match_score: r.score,
    season: r.season, season_note: r.season === "peak" ? "one of the best months to go" : r.season === "off" ? "off-season: cheaper, but expect weather or closures" : "fine, not the peak",
    weather: r.wx.label,
    cost_per_person: costBlock(r),
    cost_for_group: r0(r.cost.total * st.travelers),
    budget_per_person: st.budget,
    within_budget: r.within,
    budget_used_percent: r0(r.ratio * 100),
    travel: travelBlock(r),
    moods: r.d.tags,
    warnings: r.flags.map((f) => clean(f.m)),
    link: siteLink(ctx, st, r.d.id),
  };
}
const summary = (st: TripState) => ({
  from: originName(st.from), from_id: st.from, budget_per_person: st.budget, days: st.days, month: MONTHS[st.month - 1], month_number: st.month, travelers: st.travelers,
  group: st.group, stay: st.stay, moods: st.vibes, transport: st.transport,
});
const said = (st: TripState) => `${originName(st.from)} · ${fmt(st.budget)} each · ${st.days} days · ${MONTHS[st.month - 1]}${st.travelers > 1 ? ` · ${st.travelers} people` : ""}${st.vibes.length ? ` · ${st.vibes.join(", ")}` : ""} · ${st.stay} stay`;
const forced = (st: TripState): Mode | undefined => (st.transport === "any" ? undefined : st.transport);

// ---------- shared input pieces ----------
const MOOD_PROP: Schema = { type: "array", items: { type: "string" }, maxItems: 4, description: "Kinds of trip you want, such as beach, mountains or heritage (up to 4). Use list_catalog with kind \"moods\" for the exact list. A place must match at least one." };
const TRIP: Record<string, Schema> = { ...TRIP_PROPS };
const obj = (properties: Record<string, Schema>, required: string[] = []): Schema => ({ type: "object", properties, required });

// ---------- 1. search_trips ----------
const searchTrips: Tool = {
  name: "search_trips",
  title: "Find trips that fit a budget",
  description:
    "Find and rank places in India (and abroad when asked) that fit a budget per person, for a number of days in a given month, starting from an Indian city. " +
    "Costs are worked out with the same engine as the Pocketways website: travel (best-value flight, train, bus or car), stay, food, local transport, activities and extras, adjusted for the season and for how many people share rooms. " +
    "Use this first when someone asks \"where can I go\". Every result has a link that opens the website with the same settings.",
  inputSchema: obj({
    ...TRIP,
    moods: { ...MOOD_PROP },
    max_travel_hours: { type: "number", minimum: 1, maximum: 72, description: "Longest one-way-journey time to accept, in hours. Default 24." },
    scope: { type: "string", enum: ["india", "intl", "all"], description: "india (default), intl for abroad, or all." },
    weather: { type: "string", enum: ["any", "cold", "pleasant", "warm"], description: "Preferred weather at the destination in that month. Default any." },
    kids: { type: "boolean", description: "Travelling with small children: hides high-altitude places." },
    seniors: { type: "boolean", description: "Travelling with seniors: keeps only easy-to-reach places." },
    offbeat: { type: "boolean", description: "Only lesser-known places." },
    sort: { type: "string", enum: ["match", "cheap", "near", "rating"], description: "match (default, best overall), cheap, near (shortest journey) or rating." },
    allow_over_budget: { type: "boolean", description: "Also show places up to 20% over the budget. Default false." },
    include_off_season: { type: "boolean", description: "Include places that are in their off-season that month. Default false." },
    limit: { type: "integer", minimum: 1, maximum: 15, default: 6, description: "How many results. Default 6." },
  }),
  outputSchema: obj({ query: { type: "object" }, count: { type: "integer" }, hidden_over_budget: { type: "integer" }, trips: { type: "array", items: { type: "object" } } }, ["trips"]),
  annotations: RO,
  run(a, ctx) {
    const st = tripState(a as TripArgs, ctx);
    const { results, stats } = computeResults(st);
    const limit = (a.limit as number) ?? 6;
    const trips = results.slice(0, limit).map((r, i) => row(r, st, ctx, i + 1));
    const lines = trips.map((t) => `${t.rank}. **${t.name}** (${t.state}): ${fmt(t.cost_per_person.total)} each${st.travelers > 1 ? `, ${fmt(t.cost_for_group)} for ${st.travelers}` : ""} · ${t.travel?.label ?? "n/a"} · ${t.season === "peak" ? "best season" : t.season === "off" ? "off-season" : "ok season"} · score ${t.match_score}`);
    const miss = !trips.length
      ? `Nothing fits. ${stats.budget ? `${stats.budget} places are over budget (the cheapest hidden one costs about ${fmt(stats.cheapestHidden)} each); raise the budget or days, or set allow_over_budget.` : "Try a different month, more travel hours, fewer moods or include_off_season."}`
      : "";
    return done(
      `${said(st)}\n${trips.length ? lines.join("\n") : miss}${results.length > limit ? `\n(${results.length - limit} more fit; raise limit to see them.)` : ""}${stats.budget && trips.length ? `\n${stats.budget} more places are over budget.` : ""}\nOpen on the website: ${siteLink(ctx, st)}`,
      { query: summary(st), count: results.length, hidden_over_budget: stats.budget, ...(stats.budget ? { cheapest_over_budget_per_person: r0(stats.cheapestHidden) } : {}), trips, link: siteLink(ctx, st) },
    );
  },
};

// ---------- 2. get_destination ----------
function monthTable(d: Destination) {
  return MONTHS.map((name, i) => {
    const m = i + 1;
    const season = d.best.includes(m) ? "peak" : d.avoid.includes(m) ? "off" : "ok";
    return { month: name, month_number: m, season, weather: weather(d, m).label };
  });
}
const getDestination: Tool = {
  name: "get_destination",
  title: "Everything about one place",
  description:
    "Facts about one destination: what it is, highlights, signature food, local tips, what to skip, how it gets to the nearest station and airport, who it suits, the visa note for international places, and a 12-month table of season and weather. " +
    "Accepts an id or a name and forgives spelling (\"Pondicherry\", \"ladakh\").",
  inputSchema: obj({ destination: { type: "string", description: "Place name or id, for example \"Goa\" or \"manali\"." }, month: { type: "string", description: "Optional month to highlight (1 to 12 or a name)." } }, ["destination"]),
  outputSchema: obj({ id: { type: "string" }, name: { type: "string" }, months: { type: "array", items: { type: "object" } } }, ["id", "name"]),
  annotations: RO,
  run(a, ctx) {
    const d = destination(a.destination);
    const months = monthTable(d);
    const hl = a.month ? months[monthOf(a.month, 1) - 1] : undefined;
    const best = d.best.map((m) => SHORT[m - 1]).join(", "), avoid = d.avoid.map((m) => SHORT[m - 1]).join(", ");
    const data = {
      id: d.id, name: d.name, state: d.state, ...(d.country ? { country: d.country } : {}), international: !!d.intl,
      description: d.desc, moods: d.tags, suits: d.for, rating: d.rating,
      best_months: d.best.map((m) => MONTHS[m - 1]), avoid_months: d.avoid.map((m) => MONTHS[m - 1]),
      highlights: d.hl, must_eat: d.eat, tips: d.tips, skip: d.skip, nearby: d.near,
      getting_there: { nearest_railway_station_km: d.rail, nearest_airport_km: d.air, airport_code: d.iata ?? null },
      good_for_kids: !d.noKids, easy_for_seniors: !!d.easy, offbeat: !!d.offbeat, ...(d.visa ? { visa: d.visa, visa_easy: !!d.visaEasy } : {}),
      typical_daily_costs_budget_stay: { room_per_night: d.stay, food_per_person_per_day: d.food, local_transport_per_vehicle_per_day: d.local, activities_per_person_per_day: d.act },
      months, ...(hl ? { selected_month: hl } : {}),
      link: `${ctx.site}/#trip=${d.id}`,
    };
    return done(
      `**${d.name}**, ${d.state}${d.country ? `, ${d.country}` : ""} · rating ${d.rating} · ${d.tags.join(", ")}\n${d.desc}\nBest months: ${best}. Avoid: ${avoid || "none"}.\nHighlights: ${d.hl.join("; ")}\nEat: ${d.eat.join(", ")}\nTips: ${d.tips.join(" ")}\nSkip: ${d.skip.join(" ")}\nNearest station ${d.rail ?? "n/a"} km, airport ${d.air ?? "n/a"} km${d.visa ? `\nVisa: ${d.visa}` : ""}\n${data.link}`,
      data,
    );
  },
};

// ---------- 3. estimate_trip_cost ----------
const TIERS: Tier[] = ["hostel", "budget", "mid", "luxury"];
const estimate: Tool = {
  name: "estimate_trip_cost",
  title: "Cost of one specific trip",
  description:
    "Work out what a trip to one named place costs, line by line, from a starting city: every way of getting there (flight, train, bus, car) with price and journey time, then stay, food, local transport, activities and extras per person and for the group. " +
    "Also compares the four stay styles and says how it sits against the budget. Use it after search_trips, or when someone already knows where they want to go.",
  inputSchema: obj({ destination: { type: "string", description: "Place name or id." }, ...TRIP }, ["destination"]),
  outputSchema: obj({ destination: { type: "string" }, cost_per_person: { type: "object" }, travel_options: { type: "array", items: { type: "object" } } }, ["cost_per_person"]),
  annotations: RO,
  run(a, ctx) {
    const d = destination(a.destination);
    const st = tripState(a as TripArgs, ctx);
    const r = evaluate(st, d, forced(st));
    if (!r.mode) throw new ToolFail(`${d.name} cannot be reached from ${originName(st.from)} with the way of travelling you chose. Try transport "any".`);
    const tiers = TIERS.map((t) => { const x = evaluate({ ...st, stay: t }, d, forced(st)); return { stay: t, cost_per_person: r0(x.cost.total), cost_for_group: r0(x.cost.total * st.travelers), within_budget: x.within }; });
    const data = {
      destination: d.name, id: d.id, query: summary(st), season: r.season, weather: r.wx.label, nights: r.cost.nights,
      chosen_travel: travelBlock(r),
      travel_options: r.opts.map((o) => ({ mode: o.mode, name: o.name, hours: Math.round(o.hrs * 10) / 10, round_trip_cost_per_person: r0(o.cost), note: o.note, chosen: o === r.mode })),
      cost_per_person: costBlock(r), cost_for_group: r0(r.cost.total * st.travelers),
      per_day_per_person: r0(r.cost.total / st.days),
      budget_per_person: st.budget, within_budget: r.within, difference_from_budget_per_person: r0(st.budget - r.cost.total),
      stay_styles: tiers, warnings: r.flags.map((f) => clean(f.m)), link: siteLink(ctx, st, d.id),
    };
    const c = data.cost_per_person;
    return done(
      `${d.name} from ${originName(st.from)}, ${st.days} days in ${MONTHS[st.month - 1]} (${st.stay} stay), per person:\n` +
        `Travel ${fmt(c.travel)} (${data.chosen_travel?.label}) · Stay ${fmt(c.stay)} · Food ${fmt(c.food)} · Local ${fmt(c.local_transport)} · Activities ${fmt(c.activities)} · Extras ${fmt(c.extras)}\n` +
        `Total ${fmt(c.total)} each${st.travelers > 1 ? `, ${fmt(data.cost_for_group)} for ${st.travelers}` : ""}. ${r.within ? `That is ${fmt(data.difference_from_budget_per_person)} under the ${fmt(st.budget)} budget.` : `That is ${fmt(-data.difference_from_budget_per_person)} over the ${fmt(st.budget)} budget.`}\n` +
        `Ways to go: ${data.travel_options.map((o) => `${o.mode} ${fmt(o.round_trip_cost_per_person)} (${hrsLabel(o.hours)})`).join(", ")}\n` +
        `Stay styles: ${tiers.map((t) => `${t.stay} ${fmt(t.cost_per_person)}`).join(", ")}\n${data.link}`,
      data,
    );
  },
};

// ---------- 4. compare_destinations ----------
const compare: Tool = {
  name: "compare_destinations",
  title: "Compare places side by side",
  description:
    "Compare two to five places for the same trip (same starting city, days, month, group and stay): cost per person, journey time, season, weather and match score, with a plain verdict on which is cheapest, closest and best for the month.",
  inputSchema: obj({ destinations: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 5, description: "Two to five place names or ids." }, ...TRIP }, ["destinations"]),
  outputSchema: obj({ places: { type: "array", items: { type: "object" } }, verdict: { type: "object" } }, ["places"]),
  annotations: RO,
  run(a, ctx) {
    const ds = destinations(a.destinations as unknown[]);
    if (ds.length < 2) throw new ToolFail("Name at least two different places to compare.");
    const st = tripState(a as TripArgs, ctx);
    const rs = ds.map((d) => evaluate(st, d, forced(st))).filter((r) => r.mode);
    if (rs.length < 2) throw new ToolFail("Fewer than two of those places can be reached from that city.");
    const by = (f: (r: Result) => number) => rs.reduce((x, y) => (f(y) < f(x) ? y : x));
    const cheapest = by((r) => r.cost.total), closest = by((r) => r.mode!.hrs), best = by((r) => -r.score);
    const peak = rs.filter((r) => r.season === "peak").map((r) => r.d.name);
    const places = rs.map((r) => row(r, st, ctx));
    const verdict = { cheapest: cheapest.d.name, closest: closest.d.name, best_match: best.d.name, in_peak_season: peak, savings_cheapest_vs_dearest_per_person: r0(Math.max(...rs.map((r) => r.cost.total)) - cheapest.cost.total) };
    return done(
      `${said(st)}\n` + places.map((p) => `- **${p.name}**: ${fmt(p.cost_per_person.total)} each · ${p.travel?.label} · ${p.season} season, ${p.weather} · score ${p.match_score}${p.within_budget ? "" : " · over budget"}`).join("\n") +
        `\nCheapest: ${verdict.cheapest}. Closest: ${verdict.closest}. Best overall: ${verdict.best_match}.${peak.length ? ` In peak season: ${peak.join(", ")}.` : ""}`,
      { query: summary(st), places, verdict },
    );
  },
};

// ---------- 5. build_itinerary ----------
const buildItinerary: Tool = {
  name: "build_itinerary",
  title: "Day-by-day plan",
  description:
    "A day-by-day plan for a trip to one place: the journey, where to stay, sights for each day, breakfast, lunch and dinner with a vegetarian and a non-vegetarian choice, a local tip each day and an estimate of what each day costs. It follows the stay style, the month and the number of days.",
  inputSchema: obj({ destination: { type: "string", description: "Place name or id." }, diet: { type: "string", enum: ["both", "veg", "nonveg"], default: "both", description: "Which meal suggestions to include. Default both." }, ...TRIP }, ["destination"]),
  outputSchema: obj({ destination: { type: "string" }, days: { type: "array", items: { type: "object" } } }, ["days"]),
  annotations: RO,
  run(a, ctx) {
    const d = destination(a.destination);
    const st = tripState(a as TripArgs, ctx);
    const r = evaluate(st, d, forced(st));
    if (!r.mode) throw new ToolFail(`${d.name} cannot be reached from ${originName(st.from)} with that way of travelling.`);
    const diet = (a.diet as string) ?? "both";
    const plan = itinerary(st, r);
    const days = plan.map((p) => ({
      day: p.day, title: p.title, estimated_spend_per_person: r0(p.spend), tip: p.tip ?? null,
      schedule: p.slots.map((s) => (s.meal ? { time: s.time, kind: "meal", ...(diet !== "nonveg" ? { veg: s.meal.veg } : {}), ...(diet !== "veg" ? { nonveg: s.meal.nonveg } : {}) } : { time: s.time, kind: s.kind, text: s.text })),
    }));
    const lines = plan.map((p) => `**Day ${p.day}: ${p.title}**\n` + p.slots.map((s) => (s.meal ? `- ${s.time}: ${diet === "nonveg" ? s.meal.nonveg : diet === "veg" ? s.meal.veg : `${s.meal.veg} / ${s.meal.nonveg}`}` : `- ${s.time}: ${s.text}`)).join("\n") + (p.tip ? `\n  Tip: ${p.tip}` : ""));
    return done(
      `${d.name}, ${st.days} days in ${MONTHS[st.month - 1]} from ${originName(st.from)} (${st.stay} stay), about ${fmt(r.cost.total)} per person.\n\n${lines.join("\n\n")}\n\n${siteLink(ctx, st, d.id)}`,
      { destination: d.name, id: d.id, query: summary(st), cost_per_person: costBlock(r), travel: travelBlock(r), days, link: siteLink(ctx, st, d.id) },
    );
  },
};

// ---------- 6. plan_multi_city ----------
const legJson = (l: Leg) => ({ from: l.fromName, to: l.toName, km: r0(l.km), travel: l.opt ? { mode: l.opt.mode, hours: Math.round(l.opt.hrs * 10) / 10, one_way_cost_per_person: r0(l.opt.cost), note: l.opt.note } : null });
const multiCity: Tool = {
  name: "plan_multi_city",
  title: "Trip through several places",
  description:
    "Plan one trip through two to six places in a row, each with its own number of days: the hop between each pair (mode, hours, cost), total cost per person split into travel, stay, food, local transport and activities, a combined day-by-day plan, and warnings about long hops. Set optimise_order to let it find the shortest route.",
  inputSchema: obj({
    stops: { type: "array", minItems: 1, maxItems: MAX_STOPS, items: obj({ destination: { type: "string", description: "Place name or id." }, days: { type: "integer", minimum: 1, maximum: MAX_STOP_DAYS, description: "Days at this stop." } }, ["destination", "days"]), description: `One to ${MAX_STOPS} stops in the order of travel.` },
    optimise_order: { type: "boolean", default: false, description: "Reorder the stops into the shortest route (the first stop's position is not fixed). Default false." },
    from: TRIP.from, month: TRIP.month, travelers: TRIP.travelers, group: TRIP.group, stay: TRIP.stay,
    budget_per_person: TRIP.budget_per_person,
  }, ["stops"]),
  outputSchema: obj({ stops: { type: "array", items: { type: "object" } }, total_per_person: { type: "number" } }, ["stops"]),
  annotations: RO,
  run(a, ctx) {
    const st = tripState(a as TripArgs, ctx);
    const raw = (a.stops as { destination: string; days: number }[]).map((s) => ({ id: destination(s.destination).id, days: s.days }));
    const stops = a.optimise_order ? optimiseOrder(st.from, raw) : raw;
    const t = planMulti(st, stops);
    if (!t) throw new ToolFail("That route could not be planned. Check the places and the starting city.");
    const name = (id: string) => DESTINATIONS.find((d) => d.id === id)?.name ?? id;
    const per = { travel: r0(t.travel), stay: r0(t.stay), food: r0(t.food), local_transport: r0(t.local), activities: r0(t.act), extras: r0(t.misc), total: r0(t.total) };
    const data = {
      query: summary(st), order: stops.map((s) => name(s.id)), reordered: !!a.optimise_order && stops.some((s, i) => s.id !== raw[i].id),
      total_days: t.totalDays, total_km: r0(t.km), total_travel_hours: Math.round(t.travelHrs * 10) / 10,
      stops: t.stops.map((s) => ({ place: s.d.name, id: s.d.id, days: s.days, arrive_by: legJson(s.leg), on_the_ground_per_person: r0(s.onGround) })),
      return: legJson(t.returnLeg), cost_per_person: per, cost_for_group: r0(t.total * st.travelers), total_per_person: r0(t.total),
      within_budget: a.budget_per_person ? t.total <= st.budget : null, warnings: t.warnings,
      days: t.plan.map((p) => ({ day: p.day, title: p.title, items: p.items, tip: p.tip ?? null })),
    };
    return done(
      `${originName(st.from)} → ${data.order.join(" → ")} → ${originName(st.from)} · ${t.totalDays} days · ${r0(t.km)} km\n` +
        `Total ${fmt(t.total)} per person${st.travelers > 1 ? ` (${fmt(data.cost_for_group)} for ${st.travelers})` : ""}: travel ${fmt(per.travel)}, stay ${fmt(per.stay)}, food ${fmt(per.food)}, local ${fmt(per.local_transport)}, activities ${fmt(per.activities)}.\n` +
        data.stops.map((s) => `- ${s.arrive_by.from} → ${s.place}: ${s.arrive_by.travel ? `${s.arrive_by.travel.mode}, ${hrsLabel(s.arrive_by.travel.hours)}, ${fmt(s.arrive_by.travel.one_way_cost_per_person)}` : "n/a"} · ${s.days} days`).join("\n") +
        (t.warnings.length ? `\nWarnings: ${t.warnings.join(" ")}` : ""),
      data,
    );
  },
};

// ---------- 7. find_long_weekends ----------
const BREAK_PROPS = { from: TRIP.from, budget_per_person: TRIP.budget_per_person, travelers: TRIP.travelers, group: TRIP.group, stay: TRIP.stay };
const longWeekends: Tool = {
  name: "find_long_weekends",
  title: "Upcoming long weekends and holiday breaks",
  description:
    "The next long weekends and holiday breaks in India from today, built from the public holiday calendar: dates, how many days off you get, how many leave days you would need (usually none or one), how crowded trains, flights and hotels are likely to be, and, optionally, the best places to go for each break from your city and budget. " +
    "Use it for \"what long weekends are coming\" or \"where should I go this Diwali\".",
  inputSchema: obj({
    months_ahead: { type: "integer", minimum: 1, maximum: 24, default: 12, description: "How far to look. Default 12 months." },
    max_leave_days: { type: "integer", minimum: 0, maximum: 3, default: 1, description: "Most working days you are willing to take off. 0 or 1 gives breaks around holidays; 2 or 3 also finds longer windows. Default 1." },
    min_days: { type: "integer", minimum: 3, maximum: 12, default: 3, description: "Shortest break to show, in days. Default 3." },
    suggest_trips: { type: "boolean", default: true, description: "Add the best places for each break (needs from and budget). Default true." },
    limit: { type: "integer", minimum: 1, maximum: 12, default: 5, description: "How many breaks. Default 5." },
    ...BREAK_PROPS,
    moods: MOOD_PROP,
  }),
  outputSchema: obj({ breaks: { type: "array", items: { type: "object" } } }, ["breaks"]),
  annotations: WEB,
  async run(a, ctx) {
    const today = istToday(ctx), feed = await ctx.holidays();
    const months = (a.months_ahead as number) ?? 12, leave = (a.max_leave_days as number) ?? 1, minDays = (a.min_days as number) ?? 3, limit = (a.limit as number) ?? 5;
    let list: Break[] = leave <= 1 ? upcomingBreaks(today, months, feed) : bestFirst(leaveWindows(today, months, feed, leave)).sort((x, y) => x.start.getTime() - y.start.getTime());
    list = list.filter((b) => b.days >= minDays && b.leave.length <= leave && b.end >= today).slice(0, limit);
    const suggest = a.suggest_trips !== false;
    const base = suggest ? (a as TripArgs) : undefined;
    const breaks = list.map((b) => {
      const crowd = crowdOf(b);
      const out: Record<string, unknown> = {
        name: breakName(b), start: ymd(b.start), end: ymd(b.end), dates: `${dstr(b.start)} to ${dstr(b.end)}`, days_off: b.days,
        days_until_start: Math.max(0, Math.round((b.start.getTime() - today.getTime()) / 86_400_000)),
        leave_days_needed: b.leave.length, leave_on: b.leave.map(ymd), holidays: b.holidays.map((h) => h.name),
        crowd: crowd.level, crowd_note: crowd.why,
      };
      if (base) {
        const st = tripState({ ...base, days: Math.min(b.days, 15), month: String(b.start.getMonth() + 1) }, ctx);
        const top = computeResults({ ...st, sort: "match" }).results.slice(0, 3);
        out.suggested_trips = top.map((r) => ({ id: r.d.id, name: r.d.name, cost_per_person: r0(r.cost.total), travel: travelBlock(r)?.label, season: r.season, link: siteLink(ctx, st, r.d.id) }));
        out.plan_link = siteLink(ctx, st);
      }
      return out;
    });
    const t = breaks.map((b) => `- **${b.name}**: ${b.dates} · ${b.days_off} days${(b.leave_days_needed as number) ? `, take ${b.leave_days_needed} leave day` : ", no leave needed"} · in ${b.days_until_start} days · crowds ${b.crowd}${Array.isArray(b.suggested_trips) && b.suggested_trips.length ? `\n  Try: ${(b.suggested_trips as { name: string; cost_per_person: number }[]).map((x) => `${x.name} (${fmt(x.cost_per_person)})`).join(", ")}` : ""}`);
    return done(breaks.length ? `Upcoming breaks from today:\n${t.join("\n")}` : "No breaks of that length were found in that period.", { today: ymd(today), breaks });
  },
};

// ---------- 8. best_time_to_visit ----------
const bestTime: Tool = {
  name: "best_time_to_visit",
  title: "Best month to visit a place",
  description:
    "For one place, the season, weather and cost for each of the 12 months from a starting city, then a recommendation: the best months, the cheapest good month and the months to avoid. The cost follows the season (peak months cost more, off-season months less).",
  inputSchema: obj({ destination: { type: "string", description: "Place name or id." }, from: TRIP.from, days: TRIP.days, travelers: TRIP.travelers, group: TRIP.group, stay: TRIP.stay, transport: TRIP.transport }, ["destination"]),
  outputSchema: obj({ months: { type: "array", items: { type: "object" } }, recommendation: { type: "object" } }, ["months"]),
  annotations: RO,
  run(a, ctx) {
    const d = destination(a.destination);
    const base = tripState({ ...(a as TripArgs), month: "1" }, ctx);
    const months = MONTHS.map((name, i) => {
      const r = evaluate({ ...base, month: i + 1 }, d, forced(base));
      return { month: name, month_number: i + 1, season: r.season, weather: r.wx.label, cost_per_person: r.mode ? r0(r.cost.total) : null };
    });
    if (months.every((m) => m.cost_per_person === null)) throw new ToolFail(`${d.name} cannot be reached from ${originName(base.from)} with that way of travelling.`);
    const peak = months.filter((m) => m.season === "peak"), avoid = months.filter((m) => m.season === "off");
    const okish = months.filter((m) => m.season !== "off" && m.cost_per_person !== null);
    const cheapestGood = [...okish].sort((x, y) => (x.cost_per_person! - y.cost_per_person!))[0];
    const recommendation = {
      best_months: peak.map((m) => m.month), cheapest_decent_month: cheapestGood?.month ?? null, cheapest_decent_cost_per_person: cheapestGood?.cost_per_person ?? null,
      months_to_avoid: avoid.map((m) => m.month), note: peak.length ? `${d.name} is at its best in ${peak.map((m) => m.month).join(", ")}.` : `${d.name} has no single peak season; any month outside the off-season works.`,
    };
    return done(
      `${d.name} from ${originName(base.from)}, ${base.days} days, ${base.stay} stay, per person:\n` + months.map((m) => `${m.month.slice(0, 3)}: ${m.season} · ${m.weather} · ${m.cost_per_person === null ? "n/a" : fmt(m.cost_per_person)}`).join("\n") + `\n${recommendation.note}${recommendation.months_to_avoid.length ? ` Avoid: ${recommendation.months_to_avoid.join(", ")}.` : ""}${cheapestGood ? ` Cheapest decent month: ${cheapestGood.month} (${fmt(cheapestGood.cost_per_person!)}).` : ""}`,
      { destination: d.name, id: d.id, from: originName(base.from), days: base.days, months, recommendation },
    );
  },
};

// ---------- 9. plan_group_meetup ----------
const groupMeetup: Tool = {
  name: "plan_group_meetup",
  title: "A trip for friends in different cities",
  description:
    "Find where a group should meet when everyone starts from a different city and has a different budget. Each person's cost is worked out from their own city, and places are ranked by how many people they fit inside their budget, then by total cost, with a lighter weight on fairness. Returns what each person pays.",
  inputSchema: obj({
    people: { type: "array", minItems: 2, maxItems: 10, items: obj({ name: { type: "string", description: "A name to label this person." }, from: { type: "string", description: "Their starting city." }, budget_per_person: { type: "number", minimum: 1000, maximum: 1000000, description: "Their budget in rupees." } }, ["name", "from", "budget_per_person"]), description: "Two to ten people." },
    days: TRIP.days, month: TRIP.month,
    only: { type: "array", items: { type: "string" }, maxItems: 20, description: "Optional shortlist of places to rank instead of the whole catalogue." },
    limit: { type: "integer", minimum: 1, maximum: 12, default: 5, description: "How many places. Default 5." },
  }, ["people"]),
  outputSchema: obj({ places: { type: "array", items: { type: "object" } } }, ["places"]),
  annotations: RO,
  run(a, ctx) {
    const st = tripState({ days: a.days as number | undefined, month: a.month as string | undefined }, ctx);
    const people = (a.people as { name: string; from: string; budget_per_person: number }[]).map((p, i) => ({ id: `p${i}`, name: p.name, from: origin(p.from).id, budget: p.budget_per_person }));
    const only = Array.isArray(a.only) && a.only.length ? destinations(a.only).map((d) => d.id) : undefined;
    const rows = rankMeet(people, st.days, st.month, (a.limit as number) ?? 5, only);
    const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
    const places = rows.map((r) => {
      const d = DESTINATIONS.find((x) => x.id === r.id)!;
      return {
        id: d.id, name: d.name, state: d.state, season: r.season, fits_inside_budget: `${r.fits} of ${people.length}`, everyone_within_budget: r.all,
        total_for_group: r0(r.total), unevenness_between_cheapest_and_dearest: r0(r.spread),
        per_person: r.costs.map((c) => ({ name: names[c.id], cost: r0(c.cost), within_budget: c.within, journey_hours: Math.round(c.hrs * 10) / 10, mode: c.mode })),
      };
    });
    return done(
      places.length ? `${people.length} people, ${st.days} days in ${MONTHS[st.month - 1]}:\n` + places.map((p) => `- **${p.name}**: group total ${fmt(p.total_for_group)}, fits ${p.fits_inside_budget} · ${p.per_person.map((x) => `${x.name} ${fmt(x.cost)}`).join(", ")}`).join("\n") : "No place works for this group. Try a bigger budget, more days or fewer people.",
      { days: st.days, month: MONTHS[st.month - 1], people: people.map((p) => ({ name: p.name, from: originName(p.from), budget_per_person: p.budget })), places },
    );
  },
};

// ---------- 10. packing_list ----------
const packing: Tool = {
  name: "packing_list",
  title: "What to pack",
  description: "A packing checklist made from the place's climate, the month's weather, whether it is a domestic or international trip, the number of days and who is going.",
  inputSchema: obj({ destination: { type: "string", description: "Place name or id." }, month: TRIP.month, days: TRIP.days, group: TRIP.group }, ["destination"]),
  outputSchema: obj({ groups: { type: "array", items: { type: "object" } } }, ["groups"]),
  annotations: RO,
  run(a, ctx) {
    const d = destination(a.destination);
    const st = tripState({ month: a.month as string | undefined, days: a.days as number | undefined, group: a.group as TripArgs["group"] }, ctx);
    const groups = packingList(d, st.month, st.days, a.group ? st.group : "couple");
    return done(
      `Packing for ${d.name}, ${st.days} days in ${MONTHS[st.month - 1]} (${weather(d, st.month).label}):\n` + groups.map((g) => `**${g.title}**: ${g.items.map((i) => i.label + (i.note ? ` (${i.note})` : "")).join("; ")}`).join("\n"),
      { destination: d.name, month: MONTHS[st.month - 1], weather: weather(d, st.month).label, groups: groups.map((g) => ({ title: g.title, items: g.items.map((i) => ({ item: i.label, ...(i.note ? { note: i.note } : {}) })) })) },
    );
  },
};

// ---------- 11. list_catalog ----------
const listCatalog: Tool = {
  name: "list_catalog",
  title: "Browse cities, moods and places",
  description: "List what the planner knows: the starting cities, the moods (kinds of trip), or the destinations, which can be filtered by mood, state, country or a search word. Use it to find exact names before calling other tools.",
  inputSchema: obj({
    kind: { type: "string", enum: ["destinations", "origins", "moods"], default: "destinations", description: "What to list. Default destinations." },
    mood: { type: "string", description: "Only places with this mood (destinations only)." },
    search: { type: "string", description: "Only names, states or highlights containing this text." },
    international: { type: "boolean", description: "true for abroad only, false for India only (destinations only)." },
    limit: { type: "integer", minimum: 1, maximum: 100, default: 40, description: "Default 40." },
    offset: { type: "integer", minimum: 0, default: 0, description: "Skip this many (for the next page)." },
  }),
  outputSchema: obj({ kind: { type: "string" }, total: { type: "integer" }, items: { type: "array", items: { type: "object" } } }, ["items"]),
  annotations: RO,
  run(a) {
    const kind = (a.kind as string) ?? "destinations", limit = (a.limit as number) ?? 40, offset = (a.offset as number) ?? 0;
    if (kind === "origins") { const items = ORIGINS.map((o) => ({ id: o.id, name: o.name })); return done(`Starting cities: ${items.map((i) => i.name).join(", ")}.`, { kind, total: items.length, items }); }
    if (kind === "moods") { const items = VIBES.map((v) => ({ id: v.id, label: v.label, places: DESTINATIONS.filter((d) => d.tags.includes(v.id)).length })); return done(`Moods: ${items.map((i) => `${i.id} (${i.places})`).join(", ")}.`, { kind, total: items.length, items }); }
    let list = DESTINATIONS.slice();
    if (a.mood) { const [m] = moods([a.mood]); list = list.filter((d) => d.tags.includes(m)); }
    if (a.international !== undefined) list = list.filter((d) => !!d.intl === !!a.international);
    if (a.search) { const q = String(a.search).toLowerCase(); list = list.filter((d) => [d.name, d.state, d.country ?? "", ...d.hl, ...d.eat].join(" ").toLowerCase().includes(q)); }
    list.sort((x, y) => y.rating - x.rating || x.name.localeCompare(y.name));
    const items = list.slice(offset, offset + limit).map((d) => ({ id: d.id, name: d.name, state: d.state, ...(d.country ? { country: d.country } : {}), international: !!d.intl, moods: d.tags, best_months: d.best.map((m) => SHORT[m - 1]), rating: d.rating }));
    return done(`${list.length} places${list.length > offset + limit ? ` (showing ${offset + 1} to ${offset + items.length}, use offset for more)` : ""}:\n` + items.map((i) => `- ${i.name} (${i.state}) · ${i.moods.join(", ")} · best ${i.best_months.join(", ")}`).join("\n"), { kind, total: list.length, offset, items });
  },
};

export const TOOLS: Tool[] = [searchTrips, getDestination, estimate, compare, buildItinerary, multiCity, longWeekends, bestTime, groupMeetup, packing, listCatalog];
