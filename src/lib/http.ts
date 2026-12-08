import { NextResponse } from "next/server";
import { DbNotConfigured } from "@/db";
import { logError } from "./errors";
import { ApiError } from "./poll";

export const MAX_BODY = 4096;
const noStore = { "Cache-Control": "no-store" };

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: noStore });
/** Public answers that are the same for everyone: the browser and the CDN may keep them for a while, so repeat views are instant. */
export const okCached = (data: unknown, sMaxAge: number, swr = sMaxAge * 6) =>
  NextResponse.json(data, { headers: { "Cache-Control": `public, max-age=${Math.min(sMaxAge, 60)}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}` } });
export const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers: noStore });

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (!text.length) throw new ApiError(400, "bad body size");
  if (text.length > MAX_BODY) throw new ApiError(413, "bad body size");
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
  } catch {
    /* fall through */
  }
  throw new ApiError(400, "bad json");
}

export function handle(e: unknown) {
  if (e instanceof ApiError) return fail(e.status, e.message);
  if (e instanceof DbNotConfigured) return fail(503, "database not configured");
  console.error(e);
  void logError("api", e);
  return fail(500, "server error");
}

export const clientIp = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
