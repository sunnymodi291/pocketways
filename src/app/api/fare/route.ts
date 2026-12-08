import { alertAdmins } from "@/lib/alerts";
import { logError } from "@/lib/errors";
import { getFare } from "@/lib/fares";
import { clientIp, fail, okCached } from "@/lib/http";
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
  if (r.status === "error") {
    void logError("travelpayouts", "Travelpayouts did not answer the fare request", "/api/fare");
    void alertAdmins("travelpayouts-down", "Travelpayouts is not answering", "Live fares have stopped", ["Fare lookups to Travelpayouts are failing, so people see estimates instead of live prices. Check the token and Travelpayouts status."], "/admin/errors");
    return fail(502, "upstream");
  }
  return okCached(r.data, 300, 1800); // live fares are remembered for 6 hours on the server anyway
}