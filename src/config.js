import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, "..");

// Minimal .env loader (no dependency). Real env vars win over the file.
const envFile = path.join(ROOT, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

// Encryption key for CNICs and phone numbers at rest. In production set HAQ_SECRET.
// In dev we generate one and keep it in data/ (git-ignored) so restarts can still decrypt.
function loadSecret() {
  if (process.env.HAQ_SECRET) return process.env.HAQ_SECRET;
  const f = path.join(DATA_DIR, ".dev-secret");
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  console.warn("[haq-dost] HAQ_SECRET not set - using a generated dev key in data/.dev-secret");
  return fs.readFileSync(f, "utf8").trim();
}

function loadAdminToken() {
  if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN;
  const f = path.join(DATA_DIR, ".admin-token");
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(9).toString("base64url"), { mode: 0o600 });
  return fs.readFileSync(f, "utf8").trim();
}

export const config = {
  port: Number(process.env.PORT || 3000),
  dataDir: DATA_DIR,
  dbFile: path.join(DATA_DIR, "haqdost.db"),
  secret: loadSecret(),
  adminToken: loadAdminToken(),
  model: process.env.HAQ_MODEL || "claude-opus-5-5",
  effort: process.env.HAQ_EFFORT || "low",
  // LLM is optional. With no credentials the guided (rule-based) agent runs instead.
  llmEnabled: process.env.HAQ_LLM !== "off" && Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN),
  sms: {
    // "mock" keeps messages in the outbox table; "android" uses the SMS Gateway for Android app.
    mode: process.env.SMS_MODE || "mock",
    url: process.env.SMS_GATEWAY_URL || "",
    user: process.env.SMS_GATEWAY_USER || "",
    pass: process.env.SMS_GATEWAY_PASS || "",
    webhookSecret: process.env.SMS_WEBHOOK_SECRET || "",
  },
  bispShortcode: process.env.BISP_SHORTCODE || "8171",
  // How long personal data is kept after the last activity.
  retentionDays: Number(process.env.RETENTION_DAYS || 30),
};
