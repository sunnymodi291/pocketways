import { logError } from "@/lib/errors";
import { clientIp, fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** A visitor's browser reports an error it caught. Kept short, rate limited, and with nothing about the person. */
export async function POST(req: Request) {
  if (!(await allow("clienterr", clientIp(req), 30))) return fail(429, TOO_MANY);
  const text = await req.text().catch(() => "");
  if (!text || text.length > 6000) return fail(413, "too big");
  let b: { message?: unknown; stack?: unknown; path?: unknown };
  try { b = JSON.parse(text); } catch { return fail(400, "bad json"); }
  if (typeof b.message !== "string" || !b.message) return fail(400, "bad data");
  const err = new Error(b.message.slice(0, 400));
  err.name = "BrowserError";
  err.stack = typeof b.stack === "string" ? b.stack.slice(0, 3000) : "";
  await logError("browser", err, typeof b.path === "string" ? b.path.slice(0, 200) : "");
  return ok({ logged: true });
}
