// SMS channel via the open-source "SMS Gateway for Android" app (https://sms-gate.app).
// An ordinary Android phone with a SIM becomes the gateway: no paid SMS API, no shortcode lease.
//   Local mode:  SMS_GATEWAY_URL=http://<phone-ip>:8080
//   Cloud mode:  SMS_GATEWAY_URL=https://api.sms-gate.app/3rdparty/v1
// SMS_MODE=mock (default) keeps every message in the outbox table so the app works without a phone.
import crypto from "node:crypto";
import { config } from "./config.js";
import { addOutbox, updateOutbox } from "./db.js";
import { safeEqual, maskCnic } from "./crypto.js";

export function smsStatus() {
  return { mode: config.sms.mode, connected: config.sms.mode === "android" && Boolean(config.sms.url) };
}

/** GSM-7 keeps 160 chars/segment; Urdu script forces UCS-2 (70/segment). SMS replies use Roman Urdu. */
export function toSmsText(text, max = 480) {
  const flat = String(text).replace(/\*\*|__|`/g, "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
  return flat.length > max ? flat.slice(0, max - 3) + "..." : flat;
}

export async function sendSms(userId, to, text, purpose) {
  const body = toSmsText(text);
  // Never keep a CNIC in clear text in the outbox log.
  const logged = purpose === "bisp_8171_check" ? maskCnic(body) || "***" : body;
  if (config.sms.mode !== "android" || !config.sms.url) {
    const id = addOutbox(userId, to, logged, purpose, "simulated");
    return { ok: true, simulated: true, outboxId: id };
  }
  const id = addOutbox(userId, to, logged, purpose, "queued");
  try {
    const res = await fetch(config.sms.url.replace(/\/$/, "") + "/message", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Basic " + Buffer.from(`${config.sms.user}:${config.sms.pass}`).toString("base64"),
      },
      body: JSON.stringify({ textMessage: { text: body }, phoneNumbers: [to] }),
      signal: AbortSignal.timeout(15000),
    });
    const txt = await res.text();
    if (!res.ok) throw new Error(`gateway ${res.status}: ${txt.slice(0, 200)}`);
    let ref = null;
    try { ref = JSON.parse(txt).id ?? null; } catch {}
    updateOutbox(id, "sent", ref);
    return { ok: true, simulated: false, outboxId: id, gatewayRef: ref };
  } catch (e) {
    updateOutbox(id, "failed", null, String(e.message || e));
    return { ok: false, error: String(e.message || e), outboxId: id };
  }
}

/** Verify X-Signature = hex(HMAC-SHA256(rawBody + X-Timestamp)) when a signing key is configured. */
export function verifyWebhook(rawBody, headers) {
  if (!config.sms.webhookSecret) return true;
  const sig = headers["x-signature"], ts = headers["x-timestamp"];
  if (!sig || !ts) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const mac = crypto.createHmac("sha256", config.sms.webhookSecret).update(rawBody + ts).digest("hex");
  return safeEqual(mac, String(sig).toLowerCase());
}

/** Accepts the sms:received envelope (and older shapes) and returns {from, text} or null. */
export function parseIncoming(body) {
  if (!body || typeof body !== "object") return null;
  if (body.event && body.event !== "sms:received") return null;
  const p = body.payload || body;
  const from = p.sender || p.phoneNumber || p.from;
  const text = p.message ?? p.text;
  if (!from || typeof text !== "string") return null;
  return { from: String(from), text, id: p.messageId ? `${p.messageId}:${p.receivedAt || ""}` : body.id || null };
}

/** Register our webhook on the phone (local mode). */
export async function registerWebhook(publicUrl) {
  if (!config.sms.url) throw new Error("SMS_GATEWAY_URL not set");
  const res = await fetch(config.sms.url.replace(/\/$/, "") + "/webhooks", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(`${config.sms.user}:${config.sms.pass}`).toString("base64"),
    },
    body: JSON.stringify({ url: publicUrl.replace(/\/$/, "") + "/api/sms/incoming", event: "sms:received" }),
    signal: AbortSignal.timeout(15000),
  });
  return { status: res.status, body: await res.text() };
}
