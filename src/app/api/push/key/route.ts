import { fail, ok } from "@/lib/http";
import { publicKey, pushConfigured } from "@/lib/webpush";

export const dynamic = "force-dynamic";

/** The public key the browser needs to subscribe. 404 when notifications are not set up on this server. */
export async function GET() {
  if (!pushConfigured()) return fail(404, "notifications are not set up");
  return ok({ key: publicKey() });
}
