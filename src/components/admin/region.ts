import type { Item } from "./fields";

/** "Karnataka" or "Bali, Indonesia", without repeating a name that is the same for region and country. */
export const regionOf = (x: Item) => [...new Set([x.state, x.country].map((s) => String(s ?? "").trim()).filter(Boolean))].join(", ");