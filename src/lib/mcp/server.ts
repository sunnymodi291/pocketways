import { DESTINATIONS, ORIGINS, VIBES } from "../catalog-store";
import { MONTHS } from "../engine";
import { breakName, crowdOf, upcomingBreaks, ymd } from "../holidays";
import type { Destination } from "../types";
import type { Prompt, PromptArg, PromptMessage, Registry, Resource, ResourceTemplate } from "./protocol";
import { TOOLS } from "./tools";

export const SERVER_VERSION = "1.0.0";

const json = (v: unknown) => JSON.stringify(v, null, 2);
const startsWith = (list: string[], v: string) => list.filter((x) => x.toLowerCase().startsWith(v.toLowerCase()));

function destinationDoc(d: Destination, site: string): string {
  const best = d.best.map((m) => MONTHS[m - 1]).join(", "), avoid = d.avoid.map((m) => MONTHS[m - 1]).join(", ");
  return [
    `# ${d.name}, ${d.state}${d.country ? `, ${d.country}` : ""}`,
    d.desc,
    `- Moods: ${d.tags.join(", ")}. Suits: ${d.for.join(", ")}. Rating ${d.rating}.`,
    `- Best months: ${best}. Avoid: ${avoid || "none"}.`,
    `- Nearest railway station ${d.rail ?? "n/a"} km, airport ${d.air ?? "n/a"} km${d.iata ? ` (${d.iata})` : ""}.`,
    d.visa ? `- Visa: ${d.visa}` : "",
    `\n## Highlights\n${d.hl.map((x) => `- ${x}`).join("\n")}`,
    `\n## Eat\n${d.eat.map((x) => `- ${x}`).join("\n")}`,
    `\n## Tips\n${d.tips.map((x) => `- ${x}`).join("\n")}`,
    `\n## Skip\n${d.skip.map((x) => `- ${x}`).join("\n")}`,
    `\nNearby: ${d.near}`,
    `\nOn the website: ${site}/#trip=${d.id}`,
  ].filter(Boolean).join("\n");
}

const RESOURCES: Resource[] = [
  {
    uri: "pocketways://catalog/origins", name: "origins", title: "Starting cities", mimeType: "application/json",
    description: "Every city a trip can start from.", read: () => json(ORIGINS.map((o) => ({ id: o.id, name: o.name }))),
  },
  {
    uri: "pocketways://catalog/moods", name: "moods", title: "Trip moods", mimeType: "application/json",
    description: "The kinds of trip (beach, mountains, heritage, …) with how many places each has.",
    read: () => json(VIBES.map((v) => ({ id: v.id, label: v.label, places: DESTINATIONS.filter((d) => d.tags.includes(v.id)).length }))),
  },
  {
    uri: "pocketways://catalog/destinations", name: "destinations", title: "All destinations", mimeType: "application/json",
    description: "A short entry for every place: id, name, state, moods, best months and rating.",
    read: () => json(DESTINATIONS.map((d) => ({ id: d.id, name: d.name, state: d.state, country: d.country ?? "India", moods: d.tags, best_months: d.best.map((m) => MONTHS[m - 1]), rating: d.rating }))),
  },
  {
    uri: "pocketways://holidays/upcoming", name: "upcoming-breaks", title: "Upcoming long weekends", mimeType: "application/json",
    description: "The next 12 months of holiday breaks of three or more days, with crowd levels.",
    read: async (ctx) => {
      const t = new Date(ctx.now().getTime() + 19_800_000);
      const today = new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
      return json(upcomingBreaks(today, 12, await ctx.holidays()).map((b) => ({ name: breakName(b), start: ymd(b.start), end: ymd(b.end), days: b.days, leave_days: b.leave.length, crowd: crowdOf(b).level })));
    },
  },
  {
    uri: "pocketways://guide/how-costs-work", name: "how-costs-work", title: "How trip costs are worked out", mimeType: "text/markdown",
    description: "How the planner turns a budget into prices: travel, stay, food, local transport, activities, season and group size.",
    read: () => [
      "# How Pocketways works out a trip's cost",
      "Every figure is **per person** unless it says \"for the group\". All prices are in Indian rupees and are estimates for planning, not live fares.",
      "- **Travel** is a round trip from the starting city. Flights, trains, buses and road trips are all priced; the best value (price plus the value of your time) is chosen unless you force a mode.",
      "- **Stay** depends on the stay style (hostel, budget, mid, luxury), the number of nights (days minus one), the season (peak +15%, off-season −20%) and how many share a room.",
      "- **Food, local transport and activities** are daily costs for the place, scaled by the stay style. Local transport is per vehicle, so it is shared by the group.",
      "- **Extras** are 5% of everything else, plus a visa allowance for some international places.",
      "- **Season**: *peak* months are the best time to go, *off* months are weather-poor and cheaper, *ok* is in between. The match score rewards peak months and a good fit to your moods and group.",
      "- A trip \"fits\" when its per-person cost is within the budget per person. A group's cost per person is usually lower than a solo traveller's because rooms and local transport are shared.",
    ].join("\n"),
  },
];

const TEMPLATES: ResourceTemplate[] = [
  {
    uriTemplate: "pocketways://destination/{id}", match: /^pocketways:\/\/destination\/(?<id>[a-z0-9-]+)$/, name: "destination", title: "Destination guide", mimeType: "text/markdown",
    description: "A full guide to one place: description, best months, highlights, food, tips and what to skip. Replace {id} with a destination id.",
    read: (v, ctx) => { const d = DESTINATIONS.find((x) => x.id === v.id); return d ? destinationDoc(d, ctx.site) : null; },
    list: () => DESTINATIONS.map((d) => ({ uri: `pocketways://destination/${d.id}`, name: d.id, title: `${d.name} guide`, description: `${d.name}, ${d.state}: ${d.tags.join(", ")}` })),
    complete: (arg, value) => (arg === "id" ? startsWith(DESTINATIONS.map((d) => d.id), value) : []),
  },
];

const arg = (name: string, description: string, required = false, complete?: PromptArg["complete"]): PromptArg => ({ name, description, required, complete });
const cities = (v: string) => startsWith(ORIGINS.map((o) => o.name), v);
const months = (v: string) => startsWith([...MONTHS], v);
const places = (v: string) => startsWith(DESTINATIONS.map((d) => d.name), v);
const user = (t: string): PromptMessage[] => [{ role: "user", content: { type: "text", text: t } }];

const PROMPTS: Prompt[] = [
  {
    name: "plan_weekend_getaway", title: "Plan a getaway on a budget",
    description: "Find the best places for a budget and then plan the best one day by day.",
    arguments: [arg("from", "Starting city", true, cities), arg("budget_per_person", "Budget per person in rupees", true), arg("days", "Number of days (default 4)"), arg("month", "Month of travel", false, months), arg("mood", "Kind of trip, for example beach or mountains")],
    get: (a) => user(`Plan a trip from ${a.from} for ${a.days ?? 4} days${a.month ? ` in ${a.month}` : ""} with a budget of ₹${a.budget_per_person} per person${a.mood ? `, looking for a ${a.mood} trip` : ""}.\n\nUse the Pocketways tools: call search_trips first, compare the top two or three with compare_destinations, then build a day-by-day plan for the one you recommend with build_itinerary. Finish with the total cost per person, the best way to travel and a link to open it on the website.`),
  },
  {
    name: "compare_two_places", title: "Compare two places",
    description: "Compare two destinations for the same trip and recommend one.",
    arguments: [arg("a", "First place", true, places), arg("b", "Second place", true, places), arg("from", "Starting city", true, cities), arg("month", "Month of travel", false, months)],
    get: (a) => user(`Help me choose between ${a.a} and ${a.b} from ${a.from}${a.month ? ` in ${a.month}` : ""}.\n\nCall compare_destinations, then best_time_to_visit for each, and give me a clear recommendation with the reasons (cost, journey time, season, what each is best for).`),
  },
  {
    name: "long_weekend_plan", title: "Make the most of the next long weekend",
    description: "Find the coming long weekends and pick the best trip for one of them.",
    arguments: [arg("from", "Starting city", true, cities), arg("budget_per_person", "Budget per person in rupees", true), arg("mood", "Kind of trip")],
    get: (a) => user(`What are the best upcoming long weekends from ${a.from}, and where should I go on them with ₹${a.budget_per_person} per person${a.mood ? ` for a ${a.mood} trip` : ""}?\n\nCall find_long_weekends with suggest_trips on. Point out which breaks need no leave and which will be crowded, then pick one and build a plan for it with build_itinerary.`),
  },
  {
    name: "group_trip", title: "Plan a trip for friends in different cities",
    description: "Find a place a whole group can afford when they start from different cities.",
    arguments: [arg("people", "Who is going, one per entry, for example \"Asha from Delhi 12000, Ravi from Pune 9000\"", true), arg("days", "Number of days"), arg("month", "Month of travel", false, months)],
    get: (a) => user(`Plan a trip for this group: ${a.people}.${a.days ? ` ${a.days} days.` : ""}${a.month ? ` In ${a.month}.` : ""}\n\nCall plan_group_meetup with each person's city and budget. Explain who pays what at the best place and whether it is fair, then offer a day-by-day plan with build_itinerary.`),
  },
  {
    name: "budget_rescue", title: "Bring a trip back within budget",
    description: "A trip costs more than planned: find ways to cut the cost.",
    arguments: [arg("destination", "The place", true, places), arg("from", "Starting city", true, cities), arg("budget_per_person", "Budget per person in rupees", true), arg("month", "Month of travel", false, months)],
    get: (a) => user(`A trip to ${a.destination} from ${a.from}${a.month ? ` in ${a.month}` : ""} needs to fit ₹${a.budget_per_person} per person.\n\nCall estimate_trip_cost to see where the money goes and how each stay style compares, then best_time_to_visit for a cheaper month, and search_trips for similar places that cost less. Give me the three changes that save the most, with the rupee saving for each.`),
  },
];

export const REGISTRY: Registry = {
  info: { name: "pocketways", title: "Pocketways trip planner", version: SERVER_VERSION },
  instructions:
    "Pocketways plans budget trips from Indian cities. Money is in Indian rupees and every figure is per person unless it says otherwise. " +
    "Start with search_trips to find places that fit a budget, then use estimate_trip_cost, compare_destinations, best_time_to_visit and build_itinerary to go deeper on the ones that look good. " +
    "Use find_long_weekends for holiday breaks, plan_multi_city for a route through several places and plan_group_meetup for friends starting from different cities. " +
    "If a city or place name is rejected, the error lists close matches; list_catalog shows every valid name. Prices are planning estimates, not live fares. " +
    "Every result has a link that opens the same trip on the Pocketways website.",
  tools: TOOLS,
  resources: RESOURCES,
  templates: TEMPLATES,
  prompts: PROMPTS,
};

