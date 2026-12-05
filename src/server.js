import express from "express";
import path from "node:path";
import { config, ROOT } from "./config.js";
import * as db from "./db.js";
import { handleUserMessage, handleEvent } from "./agent.js";
import { decide, handleIncomingSms, startReminderLoop } from "./actions.js";
import { sendSms, smsStatus, verifyWebhook, parseIncoming, registerWebhook } from "./sms.js";
import { bus } from "./bus.js";
import { safeEqual, maskCnic, maskPhone } from "./crypto.js";
import { SCHEMES, LAST_REVIEWED } from "./schemes.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "64kb", verify: (req, _res, buf) => { req.rawBody = buf.toString("utf8"); } }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
  next();
});
app.use(express.static(path.join(ROOT, "public"), { extensions: ["html"], maxAge: "1h" }));

// ---------- tiny cookie session (no account, no password: the user is never asked to remember anything) ----------
function readCookie(req, name) {
  const m = (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
function sessionUser(req, res, create = false) {
  const sid = readCookie(req, "hd_sid");
  let u = sid ? db.getUser(sid) : null;
  if (!u && create) {
    u = db.createUser("web");
    res.setHeader("Set-Cookie", `hd_sid=${u.id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${config.retentionDays * 86400}${req.secure ? "; Secure" : ""}`);
  }
  return u;
}

// ---------- simple rate limit (protects the LLM budget) ----------
const hits = new Map();
function rateLimit(max, windowMs) {
  return (req, res, next) => {
    const k = req.ip + req.path, t = Date.now();
    const arr = (hits.get(k) || []).filter((x) => t - x < windowMs);
    arr.push(t); hits.set(k, arr);
    if (arr.length > max) return res.status(429).json({ error: "Thora ruk kar dobara koshish karein." });
    next();
  };
}

function stateFor(u, after = 0) {
  return {
    user: { id: u.id.slice(0, 6), lang: u.lang, phone: maskPhone(u.phone), cnic: maskCnic(u.cnic), hasProfile: Object.keys(u.profile).some((k) => !k.startsWith("_")) },
    chat: db.getChat(u.id, after),
    plan: db.getPlan(u.id),
    actions: db.listActions({ userId: u.id }).map((a) => ({ id: a.id, type: a.type, summary: a.summary, why: a.why, status: a.status, result: a.type === "bisp_8171_check" ? { reply: a.result?.reply, simulated: a.result?.simulated } : null })),
    reminders: db.listReminders(u.id).map((r) => ({ id: r.id, text: r.text, dueAt: r.due_at, status: r.status })),
    mode: config.llmEnabled ? "claude" : "guided",
    sms: smsStatus(),
  };
}

app.get("/healthz", (_req, res) => res.json({ ok: true, mode: config.llmEnabled ? "claude" : "guided", sms: smsStatus() }));
app.get("/api/schemes", (_req, res) => res.json({ lastReviewed: LAST_REVIEWED, schemes: SCHEMES }));

app.post("/api/session", (req, res) => {
  const u = sessionUser(req, res, true);
  res.json(stateFor(u));
});

app.get("/api/state", (req, res) => {
  const u = sessionUser(req, res);
  if (!u) return res.status(401).json({ error: "no session" });
  res.json(stateFor(u, Number(req.query.after || 0)));
});

app.post("/api/message", rateLimit(20, 60000), async (req, res) => {
  const u = sessionUser(req, res, true);
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "empty" });
  await handleUserMessage(u.id, text, "web");
  res.json(stateFor(db.getUser(u.id), Number(req.body?.after || 0)));
});

app.post("/api/actions/:id/decision", async (req, res) => {
  const u = sessionUser(req, res);
  const a = db.getAction(Number(req.params.id));
  if (!u || !a || a.userId !== u.id) return res.status(404).json({ error: "not found" });
  if (a.type === "volunteer_help") return res.status(403).json({ error: "only a coordinator can close this" });
  const r = await decide(a.id, Boolean(req.body?.approve), "user");
  if (!r.ok) return res.status(409).json(r);
  res.json(stateFor(db.getUser(u.id), Number(req.body?.after || 0)));
});

app.post("/api/reminders/:id/cancel", (req, res) => {
  const u = sessionUser(req, res);
  const r = u && db.listReminders(u.id).find((x) => x.id === Number(req.params.id));
  if (!r) return res.status(404).json({ error: "not found" });
  db.setReminderStatus(r.id, "cancelled");
  db.logEvent(u.id, null, "reminder_cancelled", { id: r.id });
  res.json({ ok: true });
});

app.post("/api/lang", (req, res) => {
  const u = sessionUser(req, res, true);
  db.setLang(u.id, ["ur", "en", "roman"].includes(req.body?.lang) ? req.body.lang : "ur");
  res.json({ ok: true });
});

app.post("/api/me/delete", (req, res) => {
  const u = sessionUser(req, res);
  if (u) db.deleteUser(u.id);
  res.setHeader("Set-Cookie", "hd_sid=; Path=/; Max-Age=0");
  res.json({ ok: true });
});

// ---------- SMS webhook (from the Android gateway phone) ----------
app.post("/api/sms/incoming", async (req, res) => {
  if (!verifyWebhook(req.rawBody || "", req.headers)) return res.status(401).json({ error: "bad signature" });
  const msg = parseIncoming(req.body);
  if (!msg) return res.json({ ignored: true });
  res.json({ ok: true }); // ack fast; the gateway retries on slow responses
  processIncomingSms(msg.from, msg.text).catch((e) => console.error("[sms] incoming failed", e));
});

async function processIncomingSms(from, rawText) {
  const r = handleIncomingSms(from, rawText);
  if (r.kind !== "user") return;
  let u = db.findUserByPhone(from);
  if (!u) u = db.createUser("sms", from);
  let text = rawText.trim();

  // Approval by SMS: "HAAN" / "NAHI" answers the newest pending request.
  const pending = db.listActions({ userId: u.id, status: "pending" }).find((a) => a.type !== "volunteer_help");
  if (pending && /^(haan|han|ha|ji|yes|y|ہاں)$/i.test(text)) { await decide(pending.id, true, "user"); return; }
  if (pending && /^(nahi|nahin|no|n|نہیں)$/i.test(text)) { await decide(pending.id, false, "user"); return; }

  // Numbered option replies ("2") map to the last question's options.
  const last = db.getChat(u.id, 0).reverse().find((c) => c.sender === "agent" && c.meta?.kind === "question");
  if (/^\d$/.test(text) && last?.meta?.options?.[Number(text) - 1]) text = last.meta.options[Number(text) - 1].value;

  const entries = await handleUserMessage(u.id, text, "sms");
  await replyBySms(u, entries);
}

async function replyBySms(u, entries) {
  const out = renderForSms(entries.filter((e) => e.sender !== "user"));
  if (!out) return;
  const fresh = db.getUser(u.id);
  if (fresh.phone) await sendSms(u.id, fresh.phone, out, "reply");
}

export function renderForSms(entries) {
  const parts = [];
  for (const e of entries) {
    const m = e.meta || {};
    if (m.kind === "question") parts.push(e.text + (m.options?.length ? "\n" + m.options.map((o, i) => `${i + 1}) ${o.label}`).join("  ") : ""));
    else if (m.kind === "screening") parts.push("Jaanch: " + m.results.filter((r) => ["worth_checking", "first_step", "enrolled"].includes(r.status)).map((r) => `${r.name_en.split(" (")[0]}: ${r.status === "enrolled" ? "shamil" : "check karein"}`).join("; "));
    else if (m.kind === "checklist") parts.push("Kaghzaat: " + (m.documents_ur || m.documents).join(", "));
    else if (m.kind === "approval") parts.push(`Ijazat chahiye: ${m.summary}. Jawab HAAN ya NAHI.`);
    else if (m.kind === "reminder") parts.push(`Yaad-dihani set: ${m.text}`);
    else if (m.kind === "bisp_reply") parts.push(`8171 ka jawab: ${m.reply}`);
    else if (m.kind === "handoff") parts.push("Ek volunteer jald rabta karega.");
    else if (e.text) parts.push(e.text);
  }
  return parts.join("\n");
}

// ---------- wake the agent when an action changes ----------
bus.on("action", async (a, kind) => {
  const u = db.getUser(a.userId);
  if (!u) return;
  let ev;
  if (kind === "rejected") ev = `The user rejected action #${a.id} (${a.type}). Nothing was sent.`;
  else if (kind === "waiting_reply") ev = `Action #${a.id} approved by ${a.decidedBy} and the SMS was sent to 8171${a.result?.simulated ? " (SIMULATED: no phone connected)" : ""}. Waiting for BISP's reply.`;
  else if (kind === "done" && a.type === "send_checklist_sms") ev = `Action #${a.id} approved; checklist SMS sent to the user's phone${a.result?.simulated ? " (simulated)" : ""}.`;
  else if (kind === "bisp_reply") ev = `BISP replied to action #${a.id}. Official 8171 reply text: """${a.result?.reply}"""`;
  else if (kind === "failed") ev = `Action #${a.id} (${a.type}) failed: ${a.result?.error}.`;
  else if (kind === "closed") ev = `A human volunteer closed hand-off #${a.id} and wrote to the user: "${a.result?.note || ""}"`;
  else return;
  try {
    const entries = await handleEvent(u.id, ev, u.channel);
    if (u.channel === "sms") await replyBySms(u, entries);
  } catch (e) { console.error("[bus] event handling failed", e); }
});

// ---------- coordinator dashboard API ----------
function admin(req, res, next) {
  const t = req.headers["x-admin-token"] || req.query.token;
  if (!t || !safeEqual(t, config.adminToken)) return res.status(401).json({ error: "admin token required" });
  next();
}

app.get("/api/admin/overview", admin, (_req, res) => {
  const users = db.listUsers().map((u) => {
    const plan = db.getPlan(u.id);
    return { id: u.id, channel: u.channel, phone: maskPhone(u.phone), cnic: maskCnic(u.cnic), province: u.profile.province || null, lastSeen: u.lastSeen, goal: plan?.goal || null, pending: db.listActions({ userId: u.id, status: "pending" }).length };
  });
  res.json({
    mode: config.llmEnabled ? "claude" : "guided", model: config.model, sms: smsStatus(),
    actions: db.listActions().map((a) => ({ ...a, params: a.params, result: a.result })),
    users, outbox: db.listOutbox(), inbox: db.listInbox(),
  });
});

app.get("/api/admin/users/:id", admin, (req, res) => {
  const u = db.getUser(req.params.id);
  if (!u) return res.status(404).json({ error: "not found" });
  res.json({
    id: u.id, channel: u.channel, phone: maskPhone(u.phone), cnic: maskCnic(u.cnic),
    profile: Object.fromEntries(Object.entries(u.profile).filter(([k]) => !k.startsWith("_"))),
    plan: db.getPlan(u.id), chat: db.getChat(u.id), events: db.getEvents(u.id), actions: db.listActions({ userId: u.id }), reminders: db.listReminders(u.id),
  });
});

app.get("/api/admin/users/:id/runlog", admin, (req, res) => {
  const u = db.getUser(req.params.id);
  if (!u) return res.status(404).json({ error: "not found" });
  res.setHeader("Content-Disposition", `attachment; filename="haqdost-runlog-${u.id.slice(0, 6)}.json"`);
  res.json({ exportedAt: new Date().toISOString(), mode: config.llmEnabled ? "claude" : "guided", model: config.model, plan: db.getPlan(u.id), events: db.getEvents(u.id, 5000), actions: db.listActions({ userId: u.id }) });
});

app.post("/api/admin/actions/:id/decision", admin, async (req, res) => {
  const r = await decide(Number(req.params.id), Boolean(req.body?.approve), "coordinator", String(req.body?.note || "").slice(0, 500));
  res.status(r.ok ? 200 : 409).json(r);
});

// Test harness for when no phone is connected. Clearly labelled; never used in the live demo.
app.post("/api/admin/simulate-sms", admin, async (req, res) => {
  const { from, text } = req.body || {};
  if (!from || !text) return res.status(400).json({ error: "from and text required" });
  await processIncomingSms(String(from), String(text));
  res.json({ ok: true, note: "SIMULATED inbound SMS" });
});

app.post("/api/admin/sms/register-webhook", admin, async (req, res) => {
  try { res.json(await registerWebhook(String(req.body?.publicUrl || ""))); }
  catch (e) { res.status(400).json({ error: String(e.message || e) }); }
});

app.use((err, _req, res, _next) => {
  console.error("[http]", err);
  res.status(500).json({ error: "Kuch ghalat ho gaya. Dobara koshish karein." });
});

startReminderLoop();
app.listen(config.port, () => {
  console.log(`Haq Dost on http://localhost:${config.port}  (agent: ${config.llmEnabled ? "Claude " + config.model : "guided, no LLM key"}; sms: ${config.sms.mode})`);
  console.log(`Coordinator dashboard: http://localhost:${config.port}/admin  token: ${config.adminToken}`);
});
