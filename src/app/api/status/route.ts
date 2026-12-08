import { NextResponse } from "next/server";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** What every visitor may know about the site right now: the notice an admin wrote, if any. Cached briefly. */
export async function GET() {
  const s = await getSettings();
  return NextResponse.json({ banner: s["banner.message"] }, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } });
}
