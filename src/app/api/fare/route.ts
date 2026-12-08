import { getFare } from "@/lib/fares";
import { clientIp, fail, ok } from "@/lib/http";
import { allow, TOO_MANY } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const from = q.get("from") ?? "";
  const to = q.get("to") ?? "";
  const month = q.get("month") ?? "";
  if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || !/^\d{4}-\d{2}$/.test(month)) return fail(400, "bad params");
  if (!(await allow("fare", clientIp(req), 120))) return fail(429, TOO_MANY); // the fare provider has a monthly quota

  const r = await getFare(from, to, month);
  if (r.status === "unconfigured") return fail(503, "TRAVELPAYOUTS_TOKEN not set");
  if (r.status === "error") return fail(502, "upstream");
  return ok(r.data);
}