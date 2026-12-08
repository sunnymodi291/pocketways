"use client";

import { useEffect } from "react";
import { trackStep } from "@/lib/track";

/** Counts the visit (once per tab) for the source funnel in the admin's Analytics. Renders nothing. */
export function VisitTracker() {
  useEffect(() => { trackStep("visit"); }, []);
  return null;
}
