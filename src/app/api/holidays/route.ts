import { NextResponse } from "next/server";
import { fetchHolidayFeed } from "@/lib/holiday-feed";

/** Public holidays in India for the coming years, from Google's public holiday calendar. Cached for a day. */
export async function GET() {
  const holidays = await fetchHolidayFeed();
  return NextResponse.json(
    { holidays, source: holidays.length ? "google" : "builtin" },
    { headers: { "Cache-Control": holidays.length ? "public, s-maxage=86400, stale-while-revalidate=604800" : "no-store" } },
  );
}