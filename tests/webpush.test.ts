import { createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encrypt } from "@/lib/webpush";

/** What a browser does with a push: read the header, derive the same keys, decrypt. */
function decrypt(body: Buffer, ua: ReturnType<typeof createECDH>, auth: Buffer) {
  const salt = body.subarray(0, 16);
  const idLen = body[20];
  const asPub = body.subarray(21, 21 + idLen);
  const data = body.subarray(21 + idLen);
  const secret = ua.computeSecret(asPub);
  const key = Buffer.from(hkdfSync("sha256", secret, auth, Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub]), 32));
  const cek = Buffer.from(hkdfSync("sha256", key, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", key, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([d.update(data.subarray(0, data.length - 16)), d.final()]);
  return plain.subarray(0, plain.lastIndexOf(2)).toString();
}

describe("web push encryption", () => {
  it("can be read by the receiving browser", () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    const auth = randomBytes(16);
    const msg = JSON.stringify({ title: "Flights to Goa dropped", body: "From ₹5,400" });
    const out = encrypt({ endpoint: "https://push.example/x", p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") }, msg);
    expect(out.readUInt32BE(16)).toBe(4096);
    expect(decrypt(out, ua, auth)).toBe(msg);
  });
});
