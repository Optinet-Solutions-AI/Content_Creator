import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Access tokens are stored encrypted (AES-256-GCM). The key is derived from the Meta app secret,
// which lives only in the server's environment, never in the database or the browser.

function key(): Buffer {
  const secret = process.env.TOKEN_ENCRYPTION_KEY || process.env.META_APP_SECRET;
  if (!secret) throw new Error("Connecting accounts needs META_APP_SECRET set on the server.");
  return createHash("sha256").update(`content-creator-tokens:${secret}`).digest();
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

export function decrypt(sealed: string): string {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("A stored token is unreadable. Connect the account again.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
