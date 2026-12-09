import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { SITE } from "./email";

// without AUTH_SECRET in production the links get a key nobody knows, instead of a published default anyone could forge
const KEY = process.env.AUTH_SECRET ?? (process.env.NODE_ENV === "production" ? randomBytes(32).toString("hex") : "dev-secret");
const sign = (userId: string) => createHmac("sha256", KEY).update(`unsubscribe:${userId}`).digest("base64url");

/** A link that stops every reminder email for one user, without needing them to sign in. */
export const unsubscribeUrl = (userId: string) => `${SITE}/api/unsubscribe?u=${encodeURIComponent(userId)}&t=${sign(userId)}`;

export function validUnsubscribe(userId: string, token: string) {
  const a = Buffer.from(sign(userId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}