export type Kind = "destination" | "origin" | "vibe";
export type Item = { id: string } & Record<string, unknown>;

export type Field = {
  key: string;
  label: string;
  type: "text" | "number" | "nnumber" | "bool" | "select" | "multi" | "months" | "lines" | "long";
  opts?: string[];
  hint?: string;
  required?: boolean;
  /** with `required`: how many entries are needed for a list or month picker (default 1) */
  min?: number;
  /** for a list: the number of entries that works well, as [least, most] */
  rec?: [number, number];
  /** an example shown in the empty first row or box */
  placeholder?: string;
  /** the tab this field is on */
  group: string;
  /** a small heading inside the tab */
  section?: string;
  wide?: boolean;
};

export const TAB = { place: "Place", costs: "Costs", season: "Season and travellers", guide: "Guide" };

/** What each part of the guide tab does, in plain words. */
export const SECTION_NOTE: Record<string, string> = {
  "About the place": "Shown on the destination card, in search results and at the top of its guide page.",
  "Day-by-day plan": "These build the itinerary: the sights fill each day, in this order.",
  "Food": "These become the breakfast, lunch and dinner suggestions, each with a veg and a non-veg option.",
  "Visitor tips": "Shown on the guide page and in the PDF people download.",
};

export const FIELDS: Record<Kind, Field[]> = {
  destination: [
    { key: "name", label: "Name", type: "text", required: true, group: TAB.place },
    { key: "state", label: "State or region", type: "text", required: true, group: TAB.place },
    { key: "country", label: "Country", type: "text", group: TAB.place, hint: "only for places outside India" },
    { key: "intl", label: "This place is outside India", type: "bool", group: TAB.place },
    { key: "lat", label: "Latitude", type: "number", required: true, group: TAB.place },
    { key: "lng", label: "Longitude", type: "number", required: true, group: TAB.place },
    { key: "iata", label: "Nearest airport code", type: "text", group: TAB.place, required: true, hint: "Needed for live flight prices. Three letters, such as GOI. If the place has no airport, use the nearest one." },
    { key: "id", label: "Link name", type: "text", required: true, group: TAB.place, hint: "used in links, such as /guides/goa. Can't be changed later." },
    { key: "stay", label: "Room per night (₹)", type: "number", required: true, group: TAB.costs },
    { key: "food", label: "Food per person per day (₹)", type: "number", required: true, group: TAB.costs },
    { key: "local", label: "Local transport per day (₹)", type: "number", required: true, group: TAB.costs, hint: "per vehicle" },
    { key: "act", label: "Activities per person per day (₹)", type: "number", required: true, group: TAB.costs },
    { key: "rail", label: "Road km to a railway station", type: "nnumber", group: TAB.costs, hint: "leave empty if there is no train option" },
    { key: "air", label: "Road km to an airport", type: "nnumber", group: TAB.costs, hint: "leave empty if there is no flight option" },
    { key: "best", label: "Best months to go", type: "months", group: TAB.season, required: true, hint: "Decides how high it ranks each month and what its page says. Pick at least one." },
    { key: "avoid", label: "Months to avoid", type: "months", group: TAB.season },
    { key: "clim", label: "Climate", type: "select", opts: ["beach", "desert", "gulf", "high", "hill", "plain", "trop"], required: true, group: TAB.season },
    { key: "for", label: "Good for", type: "multi", opts: ["friends", "couple", "family", "solo"], group: TAB.season },
    { key: "modes", label: "Ways to get there", type: "multi", opts: ["flight", "train", "bus", "car"], group: TAB.season, hint: "leave all off to allow every option" },
    { key: "kids", label: "Good with kids", type: "bool", group: TAB.season, section: "Good to know" },
    { key: "noKids", label: "Not suited to young kids", type: "bool", group: TAB.season, section: "Good to know" },
    { key: "easy", label: "Easy trip", type: "bool", group: TAB.season, section: "Good to know" },
    { key: "offbeat", label: "Offbeat pick", type: "bool", group: TAB.season, section: "Good to know" },
    { key: "visaEasy", label: "Visa is easy", type: "bool", group: TAB.season, section: "Good to know" },
    { key: "visa", label: "Visa note", type: "text", group: TAB.season, section: "Good to know", wide: true },
    { key: "rating", label: "Rating", type: "number", required: true, group: TAB.guide, section: "About the place", hint: "Out of 5. Shown on the card and used to rank results." },
    { key: "desc", label: "One-line description", type: "long", required: true, group: TAB.guide, section: "About the place", wide: true, placeholder: "Beaches, Portuguese lanes, sunsets and nightlife.", hint: "Keep it to one sentence, under 140 characters." },
    { key: "tags", label: "Vibes", type: "multi", group: TAB.guide, section: "About the place", required: true, hint: "People find this place through the vibe filters. Pick at least one." },
    { key: "hl", label: "Things to see and do", type: "lines", group: TAB.guide, section: "Day-by-day plan", required: true, min: 3, rec: [6, 9], placeholder: "Fort Aguada sunset and Sinquerim beach", hint: "Real sights, in a sensible order. At least 3." },
    { key: "near", label: "Day trip nearby", type: "text", group: TAB.guide, section: "Day-by-day plan", wide: true, placeholder: "Gokarna (2 h)", hint: "Added as a day-trip idea in longer plans. Say how far it is." },
    { key: "eat", label: "Dishes to try", type: "lines", group: TAB.guide, section: "Food", required: true, min: 3, rec: [5, 8], placeholder: "Goan fish thali", hint: "Just the dish name. Add some vegetarian and some non-vegetarian. At least 3." },
    { key: "tips", label: "Practical tips", type: "lines", group: TAB.guide, section: "Visitor tips", rec: [3, 5], placeholder: "Rent a scooter for ₹300–500 a day, the cheapest way around" },
    { key: "skip", label: "What to skip", type: "lines", group: TAB.guide, section: "Visitor tips", rec: [1, 3], placeholder: "Water-sports touts on the beach: compare prices first" },  ],
  origin: [
    { key: "name", label: "City name", type: "text", required: true, group: TAB.place },
    { key: "iata", label: "Airport code", type: "text", group: TAB.place, hint: "three capital letters, if the city has an airport" },
    { key: "lat", label: "Latitude", type: "number", required: true, group: TAB.place },
    { key: "lng", label: "Longitude", type: "number", required: true, group: TAB.place },
    { key: "id", label: "Link name", type: "text", required: true, group: TAB.place, hint: "lowercase letters, numbers and dashes. Can't be changed later." },
  ],
  vibe: [
    { key: "label", label: "Name shown on the chip", type: "text", required: true, group: TAB.place },
    { key: "id", label: "Link name", type: "text", required: true, group: TAB.place, hint: "destinations with a matching vibe name are listed under it. Can't be changed later." },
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
  if (!Array.isArray(item.tags) || !item.tags.length) out.push("no vibes");
  if (typeof item.desc === "string" && /Write one or two sentences/.test(item.desc)) out.push("description still a placeholder");
  return out;
}