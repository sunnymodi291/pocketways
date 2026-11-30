export type Kind = "destination" | "origin" | "vibe";
export type Item = { id: string } & Record<string, unknown>;

export type Field = {
  key: string;
  label: string;
  type: "text" | "number" | "nnumber" | "bool" | "select" | "multi" | "months" | "lines" | "long";
  opts?: string[];
  hint?: string;
  required?: boolean;
  /** shown in the group with this title */
  group: string;
  wide?: boolean;
};

const G = { basics: "Basics", costs: "Costs (budget stay style, INR)", when: "When and who", flags: "Good to know", content: "Content" };

export const FIELDS: Record<Kind, Field[]> = {
  destination: [
    { key: "id", label: "Id", type: "text", required: true, group: G.basics, hint: "lowercase, letters, numbers and dashes. Used in links." },
    { key: "name", label: "Name", type: "text", required: true, group: G.basics },
    { key: "state", label: "State or region", type: "text", required: true, group: G.basics },
    { key: "country", label: "Country (abroad only)", type: "text", group: G.basics },
    { key: "emoji", label: "Emoji", type: "text", required: true, group: G.basics },
    { key: "iata", label: "Airport code", type: "text", group: G.basics, hint: "three capital letters, for flight fares" },
    { key: "lat", label: "Latitude", type: "number", required: true, group: G.basics },
    { key: "lng", label: "Longitude", type: "number", required: true, group: G.basics },
    { key: "rating", label: "Rating (0 to 5)", type: "number", required: true, group: G.basics },
    { key: "stay", label: "Room per night", type: "number", required: true, group: G.costs },
    { key: "food", label: "Food per person per day", type: "number", required: true, group: G.costs },
    { key: "local", label: "Local transport per vehicle per day", type: "number", required: true, group: G.costs },
    { key: "act", label: "Activities per person per day", type: "number", required: true, group: G.costs },
    { key: "rail", label: "Road km to a railway station", type: "nnumber", group: G.costs, hint: "empty = not possible" },
    { key: "air", label: "Road km to an airport", type: "nnumber", group: G.costs, hint: "empty = not possible" },
    { key: "clim", label: "Climate", type: "select", opts: ["beach", "desert", "gulf", "high", "hill", "plain", "trop"], required: true, group: G.when },
    { key: "for", label: "Good for", type: "multi", opts: ["friends", "couple", "family", "solo"], group: G.when },
    { key: "modes", label: "Travel modes (empty = automatic)", type: "multi", opts: ["flight", "train", "bus", "car"], group: G.when },
    { key: "best", label: "Best months", type: "months", group: G.when },
    { key: "avoid", label: "Months to avoid", type: "months", group: G.when },
    { key: "intl", label: "Outside India", type: "bool", group: G.flags },
    { key: "visaEasy", label: "Easy visa", type: "bool", group: G.flags },
    { key: "easy", label: "Easy trip", type: "bool", group: G.flags },
    { key: "kids", label: "Good with kids", type: "bool", group: G.flags },
    { key: "noKids", label: "Not for kids", type: "bool", group: G.flags },
    { key: "nopass", label: "No pass needed", type: "bool", group: G.flags },
    { key: "offbeat", label: "Offbeat", type: "bool", group: G.flags },
    { key: "visa", label: "Visa note", type: "text", group: G.flags, wide: true },
    { key: "desc", label: "Description", type: "long", required: true, group: G.content, wide: true },
    { key: "tags", label: "Tags (one per line)", type: "lines", group: G.content, hint: "match the vibe ids, such as beach or heritage" },
    { key: "hl", label: "Highlights (one per line)", type: "lines", group: G.content },
    { key: "eat", label: "What to eat (one per line)", type: "lines", group: G.content },
    { key: "tips", label: "Tips (one per line)", type: "lines", group: G.content },
    { key: "skip", label: "What to skip (one per line)", type: "lines", group: G.content },
    { key: "near", label: "Nearby place", type: "text", group: G.content, wide: true },
  ],
  origin: [
    { key: "id", label: "Id", type: "text", required: true, group: G.basics, hint: "lowercase, letters, numbers and dashes" },
    { key: "name", label: "City name", type: "text", required: true, group: G.basics },
    { key: "iata", label: "Airport code", type: "text", group: G.basics, hint: "three capital letters" },
    { key: "lat", label: "Latitude", type: "number", required: true, group: G.basics },
    { key: "lng", label: "Longitude", type: "number", required: true, group: G.basics },
  ],
  vibe: [
    { key: "id", label: "Id", type: "text", required: true, group: G.basics, hint: "should match a tag used in destinations" },
    { key: "label", label: "Label", type: "text", required: true, group: G.basics },
    { key: "icon", label: "Emoji", type: "text", required: true, group: G.basics },
  ],
};

export const BLANK: Record<Kind, Item> = {
  destination: { id: "", name: "", state: "", emoji: "📍", clim: "plain", for: ["friends", "couple"], best: [], avoid: [], tags: [], hl: [], eat: [], tips: [], skip: [], near: "", desc: "", lat: "", lng: "", rating: "4", stay: "", food: "", local: "", act: "", rail: "", air: "" } as Item,
  origin: { id: "", name: "", lat: "", lng: "", iata: "" } as Item,
  vibe: { id: "", label: "", icon: "✨" } as Item,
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
      case "multi": { const a = (v as string[]) ?? []; if (a.length || f.required || f.key === "for") out[f.key] = a; break; }
      case "months": out[f.key] = [...((v as number[]) ?? [])].sort((a, b) => a - b); break;
      default: { const s = typeof v === "string" ? v.trim() : ""; if (s || f.required || f.key === "near") out[f.key] = s; }
    }
  }
  return out as Item;
}