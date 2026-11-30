"use client";

import { setDestinations } from "@/lib/destinations-store";
import type { Destination } from "@/lib/types";

/**
 * Hands the destinations loaded on the server to the browser. It sets them while rendering, before the components
 * below it render, so the first paint already uses the database list and matches what the server sent.
 */
export function DestinationsHydrator({ list }: { list: Destination[] }) {
  setDestinations(list);
  return null;
}