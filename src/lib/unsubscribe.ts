import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE } from "./email";

const sign = (userId: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "dev-secret").update(`unsubscribe:${userId}`).digest("base64url");

/** A link that stops every reminder email for one user, without needing them to sign in. */
export const unsubscribeUrl = (userId: string) => `${SITE}/api/unsubscribe?u=${encodeURIComponent(userId)}&t=${sign(userId)}`;

export function validUnsubscribe(userId: string, token: string) {
  const a = Buffer.from(sign(userId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}