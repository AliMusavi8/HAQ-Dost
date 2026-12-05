// Tools the agent can use. Same implementations serve the Claude agent and the guided (no-LLM) agent.
//
// Autonomy policy (shown in the UI and the docs):
//   AUTO      update_plan, ask_user, save_answers, screen_schemes, build_checklist, save_phone,
//             schedule_reminder (only to the user's own phone), escalate_to_volunteer
//   APPROVAL  request_bisp_status_check  (sends the CNIC to a third party: the user must say yes)
//             send_checklist_sms         (sends an SMS: the user must say yes)
// The agent cannot approve anything itself: approval only arrives through the user's
// button / SMS reply or the coordinator dashboard.
import * as db from "./db.js";
import { screen, buildChecklist, coerceField, nextQuestions, PROFILE_FIELDS, SAFETY_NOTE_UR } from "./schemes.js";
import { normalizeCnic, maskCnic, normalizePhone, maskPhone } from "./crypto.js";

const S = (props, required = Object.keys(props)) => ({ type: "object", properties: props, required, additionalProperties: false });

export const TOOL_DEFS = [
  {
    name: "update_plan",
    description: "Show the user your plan as a short checklist. Call it at the start, and again whenever a step's status changes. Steps are short Roman Urdu phrases.",
    input_schema: S({
      goal: { type: "string", description: "One-line goal in Roman Urdu, e.g. 'Ayesha ke liye sarkari imdad dhoondna'" },
      steps: { type: "array", items: S({ text: { type: "string" }, status: { type: "string", enum: ["todo", "doing", "done", "blocked"] } }) },
    }),
  },
  {
    name: "ask_user",
    description: "Ask the user ONE question with tap-able answer buttons (for low-literacy users). Use for every profile question. After calling it, end your turn without repeating the question.",
    input_schema: S({
      question: { type: "string", description: "Short question in the user's language" },
      field: { type: "string", enum: Object.keys(PROFILE_FIELDS).concat(["other"]) },
      options: { type: "array", items: S({ label: { type: "string" }, value: { type: "string" } }), description: "2-7 choices. Empty array for free numbers." },
    }),
  },
  {
    name: "save_answers",
    description: "Save facts the user told you into their profile. Only save what the user actually said. Values: bool as 'yes'/'no', numbers as digits, enums as listed in the field names.",
    input_schema: S({
      answers: { type: "array", items: S({ field: { type: "string", enum: Object.keys(PROFILE_FIELDS) }, value: { type: "string" } }) },
    }),
  },
  {
    name: "screen_schemes",
    description: "Run the official-rules screener on the saved profile. Returns each scheme's status (enrolled / worth_checking / first_step / unlikely / need_info), reasons, and which fields are still missing. Never guess eligibility yourself: always use this.",
    input_schema: S({}),
  },
  {
    name: "build_checklist",
    description: "Build and show the user a documents + next-steps card for every scheme worth acting on. Call after screen_schemes.",
    input_schema: S({}),
  },
  {
    name: "request_bisp_status_check",
    description: "REQUIRES USER APPROVAL. Propose sending the woman applicant's CNIC by SMS to BISP's official 8171 service to get her real eligibility/payment status. Creates an approval request; nothing is sent until the user taps Yes. Ask for the CNIC first and explain why.",
    input_schema: S({
      cnic: { type: "string", description: "13-digit CNIC of the woman applicant, as the user gave it" },
      why: { type: "string", description: "One sentence in Roman Urdu: why this check helps her" },
    }),
  },
  {
    name: "save_phone",
    description: "Save the user's own mobile number (03XXXXXXXXX) so reminders and the checklist can be sent to them by SMS. Only with their permission.",
    input_schema: S({ phone: { type: "string" } }),
  },
  {
    name: "schedule_reminder",
    description: "Schedule an SMS reminder to the user's own saved phone (e.g. 'Tehsil office jana hai, CNIC aur B-form sath le jayein'). Low risk: runs without approval, user can cancel.",
    input_schema: S({
      text: { type: "string", description: "Reminder text in Roman Urdu, under 300 characters" },
      days_from_now: { type: "integer", minimum: 0, maximum: 90 },
      hour_24: { type: "integer", minimum: 7, maximum: 21, description: "Local hour (PKT) to send" },
    }),
  },
  {
    name: "send_checklist_sms",
    description: "REQUIRES USER APPROVAL. Propose sending the documents checklist to the user's own phone by SMS, so they have it at the office. Creates an approval request.",
    input_schema: S({}),
  },
  {
    name: "escalate_to_volunteer",
    description: "Hand the case to a human volunteer/coordinator. Use when: the user is in distress or an emergency, someone asked them for money/PIN (fraud), the rules don't fit their case, they ask for a person, or a tool keeps failing.",
    input_schema: S({
      reason: { type: "string" },
      urgency: { type: "string", enum: ["normal", "urgent"] },
    }),
  },
];

export const APPROVAL_TOOLS = new Set(["request_bisp_status_check", "send_checklist_sms"]);

/** Execute one tool. Returns {content: string, isError?: boolean}. ctx = {user, runId, channel} */
export async function runTool(name, input, ctx) {
  const { user, runId } = ctx;
  const log = (kind, data) => db.logEvent(user.id, runId, kind, data);
  try {
    switch (name) {
      case "update_plan": {
        const steps = (input.steps || []).slice(0, 8).map((s) => ({ text: String(s.text).slice(0, 120), status: s.status }));
        db.setPlan(user.id, String(input.goal || "").slice(0, 160), steps);
        return ok("Plan shown to the user.");
      }
      case "ask_user": {
        const options = (input.options || []).slice(0, 7);
        db.addChat(user.id, "agent", String(input.question), { kind: "question", field: input.field, options });
        ctx.asked = true;
        return ok("Question shown with buttons. End your turn now; the user's answer will come as the next message.");
      }
      case "save_answers": {
        const fresh = db.getUser(user.id);
        const profile = { ...fresh.profile };
        const saved = [], errors = [];
        for (const a of input.answers || []) {
          const r = coerceField(a.field, a.value);
          if (r.ok) { profile[a.field] = r.value; saved.push(a.field); } else errors.push(`${a.field}: ${r.error}`);
        }
        db.saveProfile(user.id, profile);
        user.profile = profile;
        log("profile_update", { saved });
        return ok(JSON.stringify({ saved, errors, still_unknown: nextQuestions(profile) }), errors.length > 0 && saved.length === 0);
      }
      case "screen_schemes": {
        const fresh = db.getUser(user.id);
        const results = screen(fresh.profile);
        log("screening", results.map((r) => ({ id: r.id, status: r.status })));
        db.addChat(user.id, "agent", "", { kind: "screening", results: results.map(slimResult) });
        return ok(JSON.stringify({
          results: results.map((r) => ({ id: r.id, name: r.name_ur, status: r.status, reasons: r.reasons, missing: r.missing, how: r.how_ur })),
          note: "A screening card is already shown to the user. Summarise in 2-4 short sentences; do not list every scheme again.",
        }));
      }
      case "build_checklist": {
        const fresh = db.getUser(user.id);
        const cl = buildChecklist(screen(fresh.profile));
        if (!cl.steps.length) return ok("Nothing to act on yet (no scheme is worth_checking). Ask the missing questions or explain.");
        db.addChat(user.id, "agent", "", { kind: "checklist", ...cl, safety: SAFETY_NOTE_UR });
        log("checklist", { schemes: cl.steps.map((s) => s.scheme), documents: cl.documents.length });
        return ok(JSON.stringify({ shown: true, documents: cl.documents, steps: cl.steps.map((s) => s.scheme) }));
      }
      case "request_bisp_status_check": {
        const cnic = normalizeCnic(input.cnic);
        if (!cnic) return err("That is not a 13-digit CNIC. Ask the user to read it again from the card, digit by digit.");
        const pending = db.listActions({ userId: user.id, status: "pending" }).find((a) => a.type === "bisp_8171_check");
        if (pending) return ok(`An approval request (#${pending.id}) is already waiting for the user's answer.`);
        db.setCnic(user.id, cnic);
        const a = db.createAction(user.id, {
          type: "bisp_8171_check",
          params: { cnicMasked: maskCnic(cnic) },
          summary: `CNIC ${maskCnic(cnic)} ko SMS se 8171 (BISP) par bhej kar status maloom karna`,
          why: String(input.why || "").slice(0, 300),
          risk: "high",
        });
        db.addChat(user.id, "agent", "", { kind: "approval", actionId: a.id, summary: a.summary, why: a.why });
        log("approval_requested", { actionId: a.id, type: a.type, cnic: maskCnic(cnic) });
        return ok(`Approval request #${a.id} shown to the user with Yes/No buttons. Nothing has been sent. Tell the user in one sentence that you will only send it if they tap 'Haan, bhej dein'. Then end your turn.`);
      }
      case "save_phone": {
        const p = normalizePhone(input.phone);
        if (!p) return err("Not a valid Pakistani mobile number. Ask again (format 03XXXXXXXXX).");
        db.setPhone(user.id, p);
        log("phone_saved", { phone: maskPhone(p) });
        return ok(`Saved ${maskPhone(p)}.`);
      }
      case "schedule_reminder": {
        const fresh = db.getUser(user.id);
        if (!fresh.phone) return err("No phone saved. Ask for the user's mobile number and permission first (save_phone).");
        const due = pktTime(input.days_from_now, input.hour_24);
        const id = db.addReminder(user.id, String(input.text).slice(0, 300), due);
        db.addChat(user.id, "agent", "", { kind: "reminder", reminderId: id, text: input.text, dueAt: due, to: maskPhone(fresh.phone) });
        log("reminder_scheduled", { id, dueAt: new Date(due).toISOString() });
        return ok(`Reminder #${id} scheduled for ${new Date(due).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} PKT to ${maskPhone(fresh.phone)}.`);
      }
      case "send_checklist_sms": {
        const fresh = db.getUser(user.id);
        if (!fresh.phone) return err("No phone saved. Ask for the user's mobile number first (save_phone).");
        const cl = buildChecklist(screen(fresh.profile));
        if (!cl.steps.length) return err("No checklist yet. Run screen_schemes and build_checklist first.");
        const a = db.createAction(user.id, {
          type: "send_checklist_sms",
          params: {},
          summary: `Kaghzaat ki list SMS se ${maskPhone(fresh.phone)} par bhejna`,
          why: "Taake daftar jate waqt list aap ke phone mein ho.",
          risk: "high",
        });
        db.addChat(user.id, "agent", "", { kind: "approval", actionId: a.id, summary: a.summary, why: a.why });
        log("approval_requested", { actionId: a.id, type: a.type });
        return ok(`Approval request #${a.id} shown. Nothing sent yet. End your turn.`);
      }
      case "escalate_to_volunteer": {
        const a = db.createAction(user.id, {
          type: "volunteer_help",
          params: { urgency: input.urgency },
          summary: `Volunteer madad: ${String(input.reason).slice(0, 200)}`,
          why: input.reason,
          risk: input.urgency === "urgent" ? "high" : "low",
        });
        db.addChat(user.id, "agent", "", { kind: "handoff", actionId: a.id, urgency: input.urgency });
        log("escalated", { actionId: a.id, urgency: input.urgency, reason: input.reason });
        return ok(`Case #${a.id} handed to a human volunteer. Tell the user a person will follow up.`);
      }
      default:
        return err(`Unknown tool ${name}`);
    }
  } catch (e) {
    log("tool_error", { name, error: String(e.message || e) });
    return err(`Tool failed: ${e.message || e}. Do not retry more than once; if it fails again, escalate_to_volunteer.`);
  }
}

function ok(content, isError = false) { return { content, isError }; }
function err(content) { return { content, isError: true }; }

function slimResult(r) {
  return { id: r.id, name_ur: r.name_ur, name_en: r.name_en, status: r.status, reasons: r.reasons, how_ur: r.how_ur, how_en: r.how_en, official: r.official };
}

/** Timestamp for N days from now at a given hour in Pakistan time (UTC+5, no DST). */
export function pktTime(days, hour) {
  const nowPk = new Date(Date.now() + 5 * 3600000);
  const d = Date.UTC(nowPk.getUTCFullYear(), nowPk.getUTCMonth(), nowPk.getUTCDate() + Number(days || 0), Number(hour ?? 10)) - 5 * 3600000;
  return Math.max(d, Date.now() + 60000);
}
