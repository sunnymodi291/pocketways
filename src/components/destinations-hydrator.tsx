"use client";

import { setCatalog, type Catalog } from "@/lib/catalog-store";

/**
 * Hands the catalog (destinations, home cities, vibes) loaded on the server to the browser. It sets them while rendering, before the components
 * below it render, so the first paint already uses the database list and matches what the server sent.
 */
export function DestinationsHydrator({ catalog }: { catalog: Catalog }) {
  setCatalog(catalog);
  return null;
}