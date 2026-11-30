import { dishCoverage } from "@/lib/dishes";

export type Kind = "destination" | "origin" | "vibe";
export type Item = { id: string } & Record<string, unknown>;

export type Field = {
  key: string;
  label: string;
  type: "text" | "number" | "nnumber" | "bool" | "select" | "multi" | "months" | "lines" | "long";
  opts?: string[];
  /** plain names for the values of a choice, when the stored value is not friendly */
  optLabels?: Record<string, string>;
  hint?: string;
  required?: boolean;
  /** with `required`: how many entries are needed for a list or month picker (default 1) */
  min?: number;
  /** for a list: the number of entries that works well, as [least, most] */
  rec?: [number, number];
  /** an example shown in the empty first row or box */
  placeholder?: string;
  /** what switching this on does in the app, shown under a switch */
  desc?: string;
  /** a special control: "kids" is a three-way choice built from the kids and noKids switches */
  ui?: "kids";
  /** a unit shown beside a number, such as "km" */
  unit?: string;
  /** only shown when this is true of the form, such as a country for a place outside India */
  showIf?: (form: Record<string, unknown>) => boolean;
  /** rarely needed: tucked into "More options" at the bottom of its step */
  advanced?: boolean;
  /** the step this field is on */
  group: string;
  /** a heading inside the step */
  section?: string;
  wide?: boolean;
};

export const TAB = { place: "Basics", costs: "Costs", season: "When to go", guide: "Guide" };

/** What each step is for, in one plain sentence. */
export const TAB_NOTE: Record<string, string> = {
  [TAB.place]: "Where it is and how people fly there. Most of this is filled in when you search for the place.",
  [TAB.costs]: "Typical prices for one day on a budget trip, in rupees. Pocketways scales them up for mid-range and luxury trips.",
  [TAB.season]: "When the place is at its best, and what kind of place it is. This decides how high it ranks in each month.",
  [TAB.guide]: "What visitors read on the destination page. It also builds the day-by-day plan and meal suggestions.",
};

/** What each group of fields does, in plain words. */
export const SECTION_NOTE: Record<string, string> = {
  "Location on the map": "Where its pin goes on the map. Filled in from the place search, so only change it if the pin looks wrong.",
  "Flights": "Used to look up live flight prices from every home city.",
  "One day on a budget trip": "Rough prices are fine. Compare with a similar place if you are unsure.",
  "Getting there": "How far the place is from the nearest station and airport. Used to price the last leg of a trip.",
  "Best time to go": "Click the months. Green means a good time to visit, red means a bad time.",
  "Type of place": "Used to suggest the right weather, and to match trips to what people are looking for.",
  "About the place": "Shown on the destination card, in search results and at the top of its guide page.",
  "Day-by-day plan": "These build the itinerary: the sights fill each day, in this order.",
  "Food": "These become the breakfast, lunch and dinner suggestions, each with a veg and a non-veg option.",
  "Visitor tips": "Shown on the guide page and in the PDF people download.",
  "Travel options": "Which ways of travelling Pocketways offers for this place.",
  "Good to know": "Used by the trip filters, and shown on the guide page.",
  "Visa for Indians": "Affects the trip cost and the visa filter.",
};

const CLIMATE = { beach: "Beach or coast", desert: "Desert", gulf: "Gulf or city", high: "High mountains", hill: "Hills", plain: "Plains or city", trop: "Tropical or rainforest" };

export const FIELDS: Record<Kind, Field[]> = {
  destination: [
    { key: "name", label: "Place name", type: "text", required: true, group: TAB.place, placeholder: "Hampi" },
    { key: "state", label: "State or region", type: "text", required: true, group: TAB.place, placeholder: "Karnataka" },
    { key: "intl", label: "This place is outside India", type: "bool", group: TAB.place },
    { key: "country", label: "Country", type: "text", group: TAB.place, showIf: (f) => f.intl === true },
    { key: "lat", label: "Latitude", type: "number", required: true, group: TAB.place, section: "Location on the map" },
    { key: "lng", label: "Longitude", type: "number", required: true, group: TAB.place, section: "Location on the map" },
    { key: "iata", label: "Nearest airport (3-letter code)", type: "text", group: TAB.place, section: "Flights", required: true, placeholder: "GOI", hint: "Needed for live flight prices. If the place has no airport, use the nearest one." },
    { key: "id", label: "Web address name", type: "text", required: true, group: TAB.place, section: "Flights", hint: "Used in its link. Can't be changed later." },
    { key: "stay", label: "Hotel room, per night", type: "number", required: true, unit: "₹", group: TAB.costs, section: "One day on a budget trip", hint: "A basic double room." },
    { key: "food", label: "Food, per person per day", type: "number", required: true, unit: "₹", group: TAB.costs, section: "One day on a budget trip" },
    { key: "act", label: "Activities, per person per day", type: "number", required: true, unit: "₹", group: TAB.costs, section: "One day on a budget trip", hint: "Entry tickets, rides, small experiences." },
    { key: "local", label: "Local travel, per day for the group", type: "number", required: true, unit: "₹", group: TAB.costs, section: "One day on a budget trip", hint: "A taxi or a scooter for the whole group." },
    { key: "rail", label: "Distance to the nearest railway station", type: "nnumber", unit: "km", group: TAB.costs, section: "Getting there", hint: "0 if it is right there." },
    { key: "air", label: "Distance to the nearest airport", type: "nnumber", unit: "km", group: TAB.costs, section: "Getting there", hint: "0 if it is right there." },
    { key: "best", label: "Best months to go", type: "months", group: TAB.season, section: "Best time to go", required: true, hint: "Pick at least one." },
    { key: "avoid", label: "Months to avoid", type: "months", group: TAB.season, section: "Best time to go", hint: "Heavy rain, extreme heat or closed roads." },
    { key: "clim", label: "What kind of place is it?", type: "select", opts: Object.keys(CLIMATE), optLabels: CLIMATE, required: true, group: TAB.season, section: "Type of place" },
    { key: "for", label: "Who it suits", type: "multi", opts: ["friends", "couple", "family", "solo"], group: TAB.season, section: "Type of place" },
    { key: "modes", label: "Ways people can get there", type: "multi", opts: ["flight", "train", "bus", "car"], group: TAB.season, advanced: true, section: "Travel options", hint: "Switch off any that make no sense, such as flights to a remote valley. With everything on, all four are offered." },
    { key: "kids", label: "Travelling with kids", type: "bool", ui: "kids", group: TAB.season, advanced: true, section: "Good to know" },
    { key: "noKids", label: "Not suited to young kids", type: "bool", group: TAB.season, advanced: true, section: "Good to know", showIf: () => false },
    { key: "easy", label: "An easy trip", type: "bool", group: TAB.season, advanced: true, section: "Good to know", desc: "Low effort and little walking. Shown to travellers who ask for trips that are easy for elders." },
    { key: "offbeat", label: "Offbeat and less crowded", type: "bool", group: TAB.season, advanced: true, section: "Good to know", desc: "Gets an Offbeat badge, and ranks higher for travellers who ask for offbeat places." },
    { key: "visaEasy", label: "Visa is easy for Indians", type: "bool", group: TAB.season, advanced: true, section: "Visa for Indians", showIf: (f) => f.intl === true, desc: "No visa fee is added to the trip cost, and it shows for travellers who want an easy visa. Leave it off and ₹3,000 is added for the visa." },
    { key: "visa", label: "Visa note", type: "text", group: TAB.season, advanced: true, section: "Visa for Indians", wide: true, placeholder: "e-Visa online in 3 days", showIf: (f) => f.intl === true, hint: "Shown on the guide page." },    { key: "rating", label: "Rating", type: "number", required: true, unit: "of 5", group: TAB.guide, section: "About the place", hint: "Shown on the card and used to rank results." },
    { key: "desc", label: "One-line description", type: "long", required: true, group: TAB.guide, section: "About the place", wide: true, placeholder: "Beaches, Portuguese lanes, sunsets and nightlife.", hint: "One sentence, under 140 characters." },
    { key: "tags", label: "Vibes", type: "multi", group: TAB.guide, section: "About the place", required: true, hint: "People find this place through the vibe filters. Pick at least one." },
    { key: "hl", label: "Things to see and do", type: "lines", group: TAB.guide, section: "Day-by-day plan", required: true, min: 3, rec: [6, 9], placeholder: "Fort Aguada sunset and Sinquerim beach", hint: "Real sights, in a sensible order. At least 3." },
    { key: "eat", label: "Dishes to try", type: "lines", group: TAB.guide, section: "Food", required: true, min: 3, rec: [5, 8], placeholder: "Goan fish thali", hint: "Just the dish name. At least 3 dishes, covering each kind in the box above." },
    { key: "tips", label: "Practical tips", type: "lines", group: TAB.guide, section: "Visitor tips", rec: [3, 5], placeholder: "Rent a scooter for ₹300–500 a day, the cheapest way around" },
    { key: "near", label: "Day trip nearby", type: "text", group: TAB.guide, advanced: true, wide: true, placeholder: "Gokarna (2 h)", hint: "Added as a day-trip idea in longer plans. Say how far it is." },
    { key: "skip", label: "What to skip", type: "lines", group: TAB.guide, advanced: true, rec: [1, 3], placeholder: "Water-sports touts on the beach: compare prices first" },
  ],
  origin: [
    { key: "name", label: "City name", type: "text", required: true, group: TAB.place, placeholder: "Pune" },
    { key: "iata", label: "Airport (3-letter code)", type: "text", group: TAB.place, placeholder: "PNQ", hint: "If the city has an airport. Used for flight prices from here." },
    { key: "lat", label: "Latitude", type: "number", required: true, group: TAB.place, section: "Location on the map" },
    { key: "lng", label: "Longitude", type: "number", required: true, group: TAB.place, section: "Location on the map" },
    { key: "id", label: "Web address name", type: "text", required: true, group: TAB.place, hint: "Lowercase letters, numbers and dashes. Can't be changed later." },
  ],
  vibe: [
    { key: "label", label: "Name shown on the chip", type: "text", required: true, group: TAB.place, placeholder: "Beach" },
    { key: "id", label: "Web address name", type: "text", required: true, group: TAB.place, hint: "Destinations tagged with this name are listed under it. Can't be changed later." },
  ],
};
export const BLANK: Record<Kind, Item> = {
  destination: { id: "", name: "", state: "", clim: "plain", for: ["friends", "couple"], best: [], avoid: [], tags: [], hl: [], eat: [], tips: [], skip: [], near: "", desc: "", lat: "", lng: "", rating: "4", stay: "", food: "", local: "", act: "", rail: "", air: "" } as Item,
  origin: { id: "", name: "", lat: "", lng: "", iata: "" } as Item,
  vibe: { id: "", label: "" } as Item,
};

/** An item as the form edits it: numbers as text, so typing "4." works. */
export function toForm(kind: Kind, item: Item): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of FIELDS[kind]) {
    const v = item[f.key];
    if (f.type === "number" || f.type === "nnumber") out[f.key] = v == null ? "" : String(v);
    else if (f.type === "lines" || f.type === "multi" || f.type === "months") out[f.key] = Array.isArray(v) ? v : [];
    else if (f.type === "bool") out[f.key] = v === true;
    else out[f.key] = typeof v === "string" ? v : "";
  }
  return out;
}

/** The form back to the item the server checks. Empty optional fields are left out. */
export function fromForm(kind: Kind, form: Record<string, unknown>): Item {
  const out: Record<string, unknown> = {};
  for (const f of FIELDS[kind]) {
    const v = form[f.key];
    switch (f.type) {
      case "number": out[f.key] = v === "" || v == null ? undefined : Number(v); break;
      case "nnumber": out[f.key] = v === "" || v == null ? null : Number(v); break;
      case "bool": if (v === true) out[f.key] = true; break;
      case "lines": out[f.key] = ((v as string[]) ?? []).map((s) => s.trim()).filter(Boolean); break;
      case "multi": { const a = (v as string[]) ?? []; if (a.length || f.key === "for" || f.key === "tags") out[f.key] = a; break; }
      case "months": out[f.key] = [...((v as number[]) ?? [])].sort((a, b) => a - b); break;
      default: { const s = typeof v === "string" ? v.trim() : ""; if (s || f.required || f.key === "near") out[f.key] = s; }
    }
  }
  // details that only apply abroad are dropped for a place in India, even if they were typed before switching
  if (kind === "destination" && out.intl !== true) { delete out.country; delete out.visa; delete out.visaEasy; }
  return out as Item;
}

/** What is missing before a destination is good to publish, as short plain sentences. Shown as "needs attention". */
export function gaps(kind: Kind, item: Item): string[] {
  if (kind !== "destination") return kind === "origin" && !item.iata ? ["no airport code, so no flight fares from here"] : [];
  const out: string[] = [];
  if (!item.iata) out.push("no airport code");
  if (!Array.isArray(item.best) || !item.best.length) out.push("no best months");
  if (!Array.isArray(item.hl) || !item.hl.length) out.push("no highlights");
  if (!Array.isArray(item.eat) || !item.eat.length) out.push("nothing to eat listed");
  else { const c = dishCoverage(item.eat as string[]); for (const m of c.missing) out.push(m === "veg" ? "no vegetarian dish" : m === "nonveg" ? "no non-veg dish" : "no sweet, snack or drink"); }
  if (!Array.isArray(item.tags) || !item.tags.length) out.push("no vibes");
  if (typeof item.desc === "string" && /Write one or two sentences/.test(item.desc)) out.push("description still a placeholder");
  return out;
}