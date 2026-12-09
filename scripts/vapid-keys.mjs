// Prints a VAPID key pair for web push. Run once: node scripts/vapid-keys.mjs
// Put the two lines in .env (and in Vercel). Keep the private key secret.
import { generateKeyPairSync } from "node:crypto";
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const j = privateKey.export({ format: "jwk" });
const b = (s) => Buffer.from(s, "base64url");
const pub = Buffer.concat([Buffer.from([4]), b(j.x), b(j.y)]).toString("base64url");
console.log(`VAPID_PUBLIC_KEY=${pub}`);
console.log(`VAPID_PRIVATE_KEY=${j.d}`);
void publicKey;
