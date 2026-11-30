import type { Destination } from "./types";

/**
 * The destinations the app uses right now. The content lives in the database (see `destinations-server.ts`); this one
 * array is shared by everything that reads it, and `setDestinations` swaps its contents, so every
 * `DESTINATIONS.find(...)` sees live data. Empty until the list has been loaded.
 */
export const DESTINATIONS: Destination[] = [];

export function setDestinations(list: Destination[]) {
  DESTINATIONS.splice(0, DESTINATIONS.length, ...list);
}