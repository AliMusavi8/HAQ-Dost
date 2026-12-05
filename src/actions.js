// Human-approved actions: approve/reject, execute, and close the loop when BISP replies.
import * as db from "./db.js";
import { config } from "./config.js";
import { sendSms } from "./sms.js";
import { screen, buildChecklist } from "./schemes.js";
import { bus } from "./bus.js";
import { maskPhone } from "./crypto.js";

/** decidedBy: "user" | "coordinator" */
export async function decide(actionId, approve, decidedBy, note = "") {
  const a = db.getAction(actionId);
  if (!a) return { ok: false, error: "not found" };
  if (a.status !== "pending") return { ok: false, error: `already ${a.status}` };
  db.logEvent(a.userId, null, approve ? "approved" : "rejected", { actionId, by: decidedBy, note });

  if (a.type === "volunteer_help") {
    // Coordinator closes a hand-off with a message for the user.
    const updated = db.updateAction(actionId, { status: "done", decidedBy, decidedAt: Date.now(), result: { note } });
    if (note) db.addChat(a.userId, "volunteer", note);
    bus.emit("action", updated, "closed");
    return { ok: true, action: updated };
  }

  if (!approve) {
    const updated = db.updateAction(actionId, { status: "rejected", decidedBy, decidedAt: Date.now() });
    db.addChat(a.userId, "event", "", { kind: "decision", actionId, approved: false, by: decidedBy });
    bus.emit("action", updated, "rejected");
    return { ok: true, action: updated };
  }

  db.updateAction(actionId, { status: "approved", decidedBy, decidedAt: Date.now() });
  db.addChat(a.userId, "event", "", { kind: "decision", actionId, approved: true, by: decidedBy });
  const updated = await execute(db.getAction(actionId));
  bus.emit("action", updated, updated.status);
  return { ok: true, action: updated };
}

async function execute(a) {
  const user = db.getUser(a.userId);
  if (a.type === "bisp_8171_check") {
    if (!user.cnic) return db.updateAction(a.id, { status: "failed", result: { error: "CNIC missing" } });
    // 8171 accepts the CNIC digits without dashes as the SMS text.
    const r = await sendSms(user.id, config.bispShortcode, user.cnic, "bisp_8171_check");
    db.logEvent(user.id, null, "sms_sent", { actionId: a.id, to: config.bispShortcode, simulated: r.simulated, ok: r.ok, error: r.error });
    if (!r.ok) return db.updateAction(a.id, { status: "failed", result: { error: r.error } });
    return db.updateAction(a.id, { status: "waiting_reply", result: { sentAt: Date.now(), simulated: r.simulated } });
  }
  if (a.type === "send_checklist_sms") {
    const cl = buildChecklist(screen(user.profile));
    const text = "Haq Dost - zaroori kaghzaat:\n" + cl.documents_ur.map((d, i) => `${i + 1}. ${d}`).join("\n") +
      "\nBISP kabhi paise nahi mangta. Sarkari SMS sirf 8171 se.";
    const r = await sendSms(user.id, user.phone, text, "checklist");
    db.logEvent(user.id, null, "sms_sent", { actionId: a.id, to: maskPhone(user.phone), simulated: r.simulated, ok: r.ok });
    return db.updateAction(a.id, { status: r.ok ? "done" : "failed", result: r.ok ? { simulated: r.simulated } : { error: r.error } });
  }
  return db.updateAction(a.id, { status: "failed", result: { error: "unknown action type" } });
}

/** An SMS arrived at the gateway phone. Returns {handled, kind}. */
export function handleIncomingSms(from, text) {
  const isBisp = String(from).replace(/\D/g, "") === config.bispShortcode;
  if (isBisp) {
    // 8171 answers the number that asked. Our gateway asked, so match the oldest waiting check (FIFO).
    const a = db.oldestWaitingReply("bisp_8171_check");
    db.addInbox(from, text, a?.id ?? null);
    if (!a) return { handled: true, kind: "bisp_unmatched" };
    const updated = db.updateAction(a.id, { status: "done", result: { ...(a.result || {}), reply: text, repliedAt: Date.now() } });
    db.logEvent(a.userId, null, "bisp_reply", { actionId: a.id, chars: text.length });
    db.addChat(a.userId, "event", "", { kind: "bisp_reply", actionId: a.id, reply: text });
    bus.emit("action", updated, "bisp_reply");
    return { handled: true, kind: "bisp_reply", actionId: a.id };
  }
  db.addInbox(from, text);
  return { handled: false, kind: "user" };
}

// ---------- reminders ----------
export function startReminderLoop() {
  const tick = async () => {
    for (const r of db.dueReminders()) {
      const u = db.getUser(r.user_id);
      if (!u?.phone) { db.setReminderStatus(r.id, "failed"); continue; }
      const res = await sendSms(u.id, u.phone, `Haq Dost yaad-dihani: ${r.text}`, "reminder");
      db.setReminderStatus(r.id, res.ok ? "sent" : "failed");
      db.logEvent(u.id, null, "reminder_sent", { id: r.id, ok: res.ok, simulated: res.simulated });
      if (res.ok) db.addChat(u.id, "event", "", { kind: "reminder_sent", reminderId: r.id, text: r.text });
    }
  };
  setInterval(() => tick().catch((e) => console.error("[reminders]", e)), 30000).unref();
  setInterval(() => { const n = db.purgeStale(config.retentionDays); if (n) console.log(`[retention] purged ${n} users`); }, 6 * 3600000).unref();
}
