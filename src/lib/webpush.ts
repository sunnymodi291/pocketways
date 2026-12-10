import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

/**
 * Web Push without a library: VAPID (RFC 8292) to prove who is sending, and aes128gcm (RFC 8291) to encrypt the message.
 * Server only. Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (made by scripts/vapid-keys.mjs).
 */
export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url?: string; tag?: string; /** the history line this belongs to, so a tap can be counted */ lid?: number };

/** Push services want a contact for the sender (Apple rejects a token without one). The site address does, and keeps every email private. */
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100").replace(/\/$/, "");

const b64 = (s: string) => Buffer.from(s, "base64url");
const enc = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export const pushConfigured = () => !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY;
export const publicKey = () => process.env.VAPID_PUBLIC_KEY ?? "";

function vapidHeader(endpoint: string) {
  const pub = b64(process.env.VAPID_PUBLIC_KEY!);
  const key = createPrivateKey({ key: { kty: "EC", crv: "P-256", d: process.env.VAPID_PRIVATE_KEY!, x: enc(pub.subarray(1, 33)), y: enc(pub.subarray(33, 65)) }, format: "jwk" });
  const head = enc(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE }));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${enc(sig)}, k=${process.env.VAPID_PUBLIC_KEY}`;
}

/** The message, encrypted so only the person's browser can read it. */
export function encrypt(sub: PushSub, text: string) {
  const ua = b64(sub.p256dh), auth = b64(sub.auth);
  const ecdh = createECDH("prime256v1");
  const asPub = ecdh.generateKeys();
  const secret = ecdh.computeSecret(ua);
  const key = Buffer.from(hkdfSync("sha256", secret, auth, Buffer.concat([Buffer.from("WebPush: info\0"), ua, asPub]), 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", key, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", key, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const c = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, body]);
}

/** "sent", "gone" (the device unsubscribed, forget it) or "failed" (try again another time). */
export async function sendPush(sub: PushSub, payload: PushPayload): Promise<"sent" | "gone" | "failed"> {
  if (!pushConfigured()) return "failed";
  try {
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "normal", Authorization: vapidHeader(sub.endpoint) },
      body: new Uint8Array(encrypt(sub, JSON.stringify(payload))),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return "sent";
    return res.status === 404 || res.status === 410 ? "gone" : "failed";
  } catch { return "failed"; }
}
