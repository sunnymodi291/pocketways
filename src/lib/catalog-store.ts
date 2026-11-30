import type { Destination, Origin, Vibe } from "./types";

/**
 * The content the app runs on, loaded from the database (see `catalog-server.ts`). These are shared, live
 * arrays and one lookup object: `setCatalog` swaps what is inside, so every `DESTINATIONS.find(...)` sees live data.
 * They are empty until the catalog has been loaded.
 */
export const DESTINATIONS: Destination[] = [];
export const ORIGINS: Origin[] = [];
export const VIBES: Vibe[] = [];
/** Airport code for each city and destination id, built from the `iata` fields. */
export const IATA: Record<string, string> = {};

export interface Catalog {
  destinations: Destination[];
  origins: Origin[];
  vibes: Vibe[];
}

export function setCatalog(c: Catalog) {
  DESTINATIONS.splice(0, DESTINATIONS.length, ...c.destinations);
  ORIGINS.splice(0, ORIGINS.length, ...c.origins);
  VIBES.splice(0, VIBES.length, ...c.vibes);
  for (const k of Object.keys(IATA)) delete IATA[k];
  for (const x of [...c.origins, ...c.destinations]) if (x.iata) IATA[x.id] = x.iata;
}