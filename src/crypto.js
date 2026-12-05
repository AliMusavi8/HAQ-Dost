import crypto from "node:crypto";
import { config } from "./config.js";

const key = crypto.createHash("sha256").update("haq-dost:enc:" + config.secret).digest();
const hmacKey = crypto.createHash("sha256").update("haq-dost:mac:" + config.secret).digest();

/** AES-256-GCM. Output: base64url(iv | tag | ciphertext). */
export function encrypt(plain) {
  if (plain == null || plain === "") return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(String(plain), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url");
}

export function decrypt(blob) {
  if (!blob) return null;
  const b = Buffer.from(blob, "base64url");
  const d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

/** Deterministic keyed hash, for looking a phone number up without storing it in clear. */
export function lookupHash(value) {
  return crypto.createHmac("sha256", hmacKey).update(String(value)).digest("hex");
}

export function normalizeCnic(s) {
  const d = String(s || "").replace(/\D/g, "");
  return d.length === 13 ? d : null;
}

export function maskCnic(cnic) {
  const d = normalizeCnic(cnic);
  return d ? `${d.slice(0, 5)}-*******-${d.slice(12)}` : null;
}

/** Pakistani mobile numbers to +92XXXXXXXXXX. Returns null when it doesn't look like one. */
export function normalizePhone(s) {
  let d = String(s || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0092")) d = d.slice(2);
  if (d.startsWith("03") && d.length === 11) d = "92" + d.slice(1);
  if (d.startsWith("3") && d.length === 10) d = "92" + d;
  return /^923\d{9}$/.test(d) ? "+" + d : null;
}

export function maskPhone(p) {
  const n = normalizePhone(p);
  return n ? `${n.slice(0, 6)}*****${n.slice(-2)}` : (p ? "***" : null);
}

export function randomId(bytes = 12) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
