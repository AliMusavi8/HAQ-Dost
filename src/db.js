import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";
import { encrypt, decrypt, lookupHash, randomId, normalizePhone, maskPhone } from "./crypto.js";

export const db = new DatabaseSync(config.dbFile);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,              -- web | sms
  phone_hash TEXT UNIQUE,             -- HMAC of phone, for lookup
  phone_enc TEXT,                     -- AES-GCM encrypted phone
  cnic_enc TEXT,                      -- AES-GCM encrypted CNIC
  profile_enc TEXT,                   -- AES-GCM encrypted JSON profile
  lang TEXT DEFAULT 'ur',
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS llm_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,               -- user | agent | event
  text TEXT NOT NULL,
  meta_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS plans (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  goal TEXT,
  steps_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  params_json TEXT NOT NULL,
  summary TEXT NOT NULL,
  why TEXT,
  risk TEXT NOT NULL,                 -- low | high
  status TEXT NOT NULL,               -- pending | approved | rejected | executed | waiting_reply | done | failed
  decided_by TEXT,
  result_json TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  due_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled',  -- scheduled | sent | cancelled | failed
  sent_at INTEGER
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  run_id TEXT,
  kind TEXT NOT NULL,
  data_json TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  to_enc TEXT NOT NULL,
  to_mask TEXT NOT NULL,
  text TEXT NOT NULL,
  purpose TEXT,
  status TEXT NOT NULL,               -- queued | sent | failed | simulated
  gateway_ref TEXT,
  error TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_mask TEXT NOT NULL,
  from_hash TEXT,
  text TEXT NOT NULL,
  matched_action INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_user ON chat(user_id, id);
CREATE INDEX IF NOT EXISTS idx_actions_status ON actions(status);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, id);
`);

const now = () => Date.now();
const maskCnicIn = (s) => String(s ?? "").replace(/\b(\d{5})-?\d{7}-?(\d)\b/g, "$1-*******-$2");
const j = (v) => JSON.stringify(v ?? null);
const pj = (s, d = null) => { try { return s == null ? d : JSON.parse(s); } catch { return d; } };

// ---------- users ----------
export function createUser(channel, phone = null) {
  const id = randomId();
  const p = phone ? normalizePhone(phone) : null;
  db.prepare(`INSERT INTO users (id, channel, phone_hash, phone_enc, profile_enc, created_at, last_seen)
              VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(id, channel, p ? lookupHash(p) : null, p ? encrypt(p) : null, encrypt("{}"), now(), now());
  return getUser(id);
}

export function getUser(id) {
  const r = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!r) return null;
  return {
    id: r.id, channel: r.channel, lang: r.lang, createdAt: r.created_at, lastSeen: r.last_seen,
    phone: r.phone_enc ? decrypt(r.phone_enc) : null,
    cnic: r.cnic_enc ? decrypt(r.cnic_enc) : null,
    profile: pj(decrypt(r.profile_enc), {}) || {},
  };
}

export function findUserByPhone(phone) {
  const p = normalizePhone(phone);
  if (!p) return null;
  const r = db.prepare("SELECT id FROM users WHERE phone_hash = ?").get(lookupHash(p));
  return r ? getUser(r.id) : null;
}

export function touchUser(id) { db.prepare("UPDATE users SET last_seen = ? WHERE id = ?").run(now(), id); }

export function saveProfile(id, profile) {
  db.prepare("UPDATE users SET profile_enc = ?, last_seen = ? WHERE id = ?").run(encrypt(j(profile)), now(), id);
}

export function setCnic(id, cnic) { db.prepare("UPDATE users SET cnic_enc = ? WHERE id = ?").run(encrypt(cnic), id); }

export function setPhone(id, phone) {
  const p = normalizePhone(phone);
  if (!p) return false;
  const other = db.prepare("SELECT id FROM users WHERE phone_hash = ?").get(lookupHash(p));
  if (other && other.id !== id) db.prepare("UPDATE users SET phone_hash = NULL WHERE id = ?").run(other.id);
  db.prepare("UPDATE users SET phone_hash = ?, phone_enc = ? WHERE id = ?").run(lookupHash(p), encrypt(p), id);
  return true;
}

export function setLang(id, lang) { db.prepare("UPDATE users SET lang = ? WHERE id = ?").run(lang, id); }

export function deleteUser(id) {
  db.prepare("DELETE FROM outbox WHERE user_id = ?").run(id);
  db.prepare("DELETE FROM events WHERE user_id = ?").run(id);
  db.prepare("DELETE FROM users WHERE id = ?").run(id);
}

export function listUsers() {
  return db.prepare("SELECT id FROM users ORDER BY last_seen DESC LIMIT 200").all().map((r) => getUser(r.id));
}

// ---------- LLM conversation (append-only, raw content blocks) ----------
export function appendLlm(userId, role, content) {
  db.prepare("INSERT INTO llm_messages (user_id, role, content_json) VALUES (?, ?, ?)").run(userId, role, encrypt(j(content)));
}
export function getLlm(userId) {
  return db.prepare("SELECT role, content_json FROM llm_messages WHERE user_id = ? ORDER BY id").all(userId)
    .map((r) => ({ role: r.role, content: pj(decrypt(r.content_json)) }));
}

// ---------- chat transcript (what the user sees) ----------
export function addChat(userId, sender, text, meta = null) {
  const r = db.prepare("INSERT INTO chat (user_id, sender, text, meta_json, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(userId, sender, maskCnicIn(text), meta ? j(meta) : null, now());
  return Number(r.lastInsertRowid);
}
export function getChat(userId, afterId = 0) {
  return db.prepare("SELECT * FROM chat WHERE user_id = ? AND id > ? ORDER BY id").all(userId, afterId)
    .map((r) => ({ id: r.id, sender: r.sender, text: r.text, meta: pj(r.meta_json), at: r.created_at }));
}

// ---------- plan ----------
export function setPlan(userId, goal, steps) {
  db.prepare(`INSERT INTO plans (user_id, goal, steps_json, updated_at) VALUES (?, ?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET goal = excluded.goal, steps_json = excluded.steps_json, updated_at = excluded.updated_at`)
    .run(userId, goal, j(steps), now());
}
export function getPlan(userId) {
  const r = db.prepare("SELECT * FROM plans WHERE user_id = ?").get(userId);
  return r ? { goal: r.goal, steps: pj(r.steps_json, []), updatedAt: r.updated_at } : null;
}

// ---------- actions (approval queue) ----------
export function createAction(userId, { type, params, summary, why, risk }) {
  const r = db.prepare(`INSERT INTO actions (user_id, type, params_json, summary, why, risk, status, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`)
    .run(userId, type, j(params), summary, why || null, risk, now());
  return getAction(Number(r.lastInsertRowid));
}
export function getAction(id) {
  const r = db.prepare("SELECT * FROM actions WHERE id = ?").get(id);
  return r ? rowToAction(r) : null;
}
function rowToAction(r) {
  return {
    id: r.id, userId: r.user_id, type: r.type, params: pj(r.params_json, {}), summary: r.summary, why: r.why,
    risk: r.risk, status: r.status, decidedBy: r.decided_by, result: pj(r.result_json), createdAt: r.created_at, decidedAt: r.decided_at,
  };
}
export function updateAction(id, fields) {
  const a = getAction(id);
  if (!a) return null;
  const next = { ...a, ...fields };
  db.prepare("UPDATE actions SET status = ?, decided_by = ?, result_json = ?, decided_at = ? WHERE id = ?")
    .run(next.status, next.decidedBy ?? null, j(next.result), next.decidedAt ?? null, id);
  return getAction(id);
}
export function listActions({ userId, status } = {}) {
  let sql = "SELECT * FROM actions WHERE 1=1", args = [];
  if (userId) { sql += " AND user_id = ?"; args.push(userId); }
  if (status) { sql += " AND status = ?"; args.push(status); }
  return db.prepare(sql + " ORDER BY id DESC LIMIT 200").all(...args).map(rowToAction);
}
export function oldestWaitingReply(type) {
  const r = db.prepare("SELECT * FROM actions WHERE status = 'waiting_reply' AND type = ? ORDER BY decided_at ASC LIMIT 1").get(type);
  return r ? rowToAction(r) : null;
}

// ---------- reminders ----------
export function addReminder(userId, text, dueAt) {
  const r = db.prepare("INSERT INTO reminders (user_id, text, due_at) VALUES (?, ?, ?)").run(userId, text, dueAt);
  return Number(r.lastInsertRowid);
}
export function dueReminders() {
  return db.prepare("SELECT * FROM reminders WHERE status = 'scheduled' AND due_at <= ?").all(now());
}
export function listReminders(userId) {
  return db.prepare("SELECT * FROM reminders WHERE user_id = ? ORDER BY due_at").all(userId);
}
export function setReminderStatus(id, status) {
  db.prepare("UPDATE reminders SET status = ?, sent_at = ? WHERE id = ?").run(status, status === "sent" ? now() : null, id);
}

// ---------- run log ----------
export function logEvent(userId, runId, kind, data) {
  db.prepare("INSERT INTO events (user_id, run_id, kind, data_json, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(userId, runId, kind, j(data), now());
}
export function getEvents(userId, limit = 500) {
  return db.prepare("SELECT * FROM events WHERE user_id = ? ORDER BY id DESC LIMIT ?").all(userId, limit).reverse()
    .map((r) => ({ id: r.id, runId: r.run_id, kind: r.kind, data: pj(r.data_json), at: r.created_at }));
}

// ---------- SMS ----------
export function addOutbox(userId, to, text, purpose, status) {
  const r = db.prepare("INSERT INTO outbox (user_id, to_enc, to_mask, text, purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(userId, encrypt(to), /^\d{3,6}$/.test(to) ? to : maskPhone(to), maskCnicIn(text), purpose, status, now());
  return Number(r.lastInsertRowid);
}
export function updateOutbox(id, status, gatewayRef = null, error = null) {
  db.prepare("UPDATE outbox SET status = ?, gateway_ref = ?, error = ? WHERE id = ?").run(status, gatewayRef, error, id);
}
export function listOutbox(limit = 100) {
  return db.prepare("SELECT id, user_id, to_mask, text, purpose, status, error, created_at FROM outbox ORDER BY id DESC LIMIT ?").all(limit);
}
export function addInbox(from, text, matchedAction = null) {
  const p = normalizePhone(from);
  db.prepare("INSERT INTO inbox (from_mask, from_hash, text, matched_action, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(p ? maskPhone(p) : String(from).slice(0, 8), p ? lookupHash(p) : null, maskCnicIn(text), matchedAction, now());
}
export function listInbox(limit = 100) {
  return db.prepare("SELECT id, from_mask, text, matched_action, created_at FROM inbox ORDER BY id DESC LIMIT ?").all(limit);
}

// ---------- retention ----------
export function purgeStale(days) {
  const cutoff = now() - days * 86400000;
  const stale = db.prepare("SELECT id FROM users WHERE last_seen < ?").all(cutoff);
  for (const s of stale) deleteUser(s.id);
  return stale.length;
}
