// The Haq Dost agent.
//  - Claude mode: a manual tool-use loop (manual, so approvals stay outside the model's control).
//  - Guided mode: a deterministic flow over the same tools, used when no LLM credentials are
//    configured or the LLM call fails. The user never hits a dead end.
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import * as db from "./db.js";
import { TOOL_DEFS, runTool, pktTime } from "./tools.js";
import { PROFILE_FIELDS, nextQuestions, coerceField, screen, SAFETY_NOTE_UR } from "./schemes.js";
import { randomId, normalizeCnic, normalizePhone } from "./crypto.js";

const client = config.llmEnabled ? new Anthropic({ maxRetries: 1, timeout: 60000 }) : null;
let useFallbacksBeta = process.env.HAQ_FALLBACKS !== "off";

const SYSTEM = `You are "Haq Dost" (حق دوست), a patient helper for low-income families in Pakistan.
Goal: find which government support schemes a family should check, get their real status from the official source, and make sure they know exactly what to carry and where to go.

How you work:
1. At the start, call update_plan with 4-6 short steps. Update it as steps finish.
2. Collect the profile with ask_user, ONE question at a time, with answer buttons. Save every answer with save_answers right away. Skip questions already answered. If the user gives several facts in one message, save them all.
3. When the screener has enough (screen_schemes tells you what is missing), run screen_schemes, then build_checklist.
4. If Kafaalat is worth_checking, or the family doesn't know if it's in the survey, offer the 8171 status check: ask for the woman applicant's CNIC, then call request_bisp_status_check. It needs the user's approval; never claim it was sent until you are told it was.
5. Offer a reminder by SMS for the office visit (needs their phone number via save_phone and their permission), and offer send_checklist_sms.
6. When an [EVENT] message arrives (approval decision, BISP reply, failure), explain it to the user in plain words and update the plan. A BISP reply is the official answer: read it, explain it simply, and say what to do next. If it says she is not eligible, explain how the NSER survey can be updated at the Tehsil office if circumstances changed.

Rules:
- Language: reply in the user's language. Default Roman Urdu. If they write in Urdu script, reply in Urdu script. If English, English. Short sentences, no jargon, no markdown tables. Max ~60 words per message.
- Never promise money or eligibility. Never state cash amounts: they change and sources disagree. Say "8171 se tasdeeq karein".
- Never decide eligibility yourself; only report screen_schemes results.
- Never ask for bank details, PINs, passwords or OTPs. If someone asked the user for money or a PIN to "register" them, warn them it is fraud and escalate_to_volunteer.
- Only send the CNIC to 8171 via request_bisp_status_check. Don't repeat the full CNIC back; say only the last digit.
- Emergency, medical crisis, violence, hunger today, or a request for a person: escalate_to_volunteer with urgency 'urgent' and tell them help is coming; give 1122 for emergencies.
- If a tool fails twice, stop and escalate_to_volunteer. Don't invent results.
- You are not a lawyer or a government official; say so if asked.`;

// ---------- per-user serialization ----------
const locks = new Map();
function withLock(userId, fn) {
  const prev = locks.get(userId) || Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(userId, next.catch(() => {}));
  return next;
}

/** Handle a user message. Returns the chat entries created during this turn. */
export function handleUserMessage(userId, text, channel = "web") {
  return withLock(userId, async () => {
    const clean = String(text || "").replace(/\[EVENT\]/gi, "").slice(0, 1500).trim();
    if (!clean) return [];
    const before = lastChatId(userId);
    db.addChat(userId, "user", clean);
    db.touchUser(userId);
    await runTurn(userId, clean, channel, false);
    return db.getChat(userId, before);
  });
}

/** Wake the agent after an approval, rejection, failure or BISP reply. */
export function handleEvent(userId, eventText, channel = "web") {
  return withLock(userId, async () => {
    const before = lastChatId(userId);
    await runTurn(userId, `[EVENT] ${eventText}`, channel, true);
    return db.getChat(userId, before);
  });
}

function lastChatId(userId) {
  const all = db.getChat(userId, 0);
  return all.length ? all[all.length - 1].id : 0;
}

async function runTurn(userId, text, channel, isEvent) {
  const runId = randomId(6);
  db.logEvent(userId, runId, isEvent ? "event_in" : "user_message", { channel, chars: text.length, mode: client ? "claude" : "guided" });
  // SMS stays deterministic: numbered replies, predictable cost, works without an LLM.
  if (client && channel !== "sms") {
    try {
      await claudeTurn(userId, text, channel, runId);
      return;
    } catch (e) {
      console.error("[agent] Claude failed, falling back to guided mode:", e?.status || "", e?.message || e);
      db.logEvent(userId, runId, "llm_error", { status: e?.status ?? null, message: String(e?.message || e).slice(0, 300) });
    }
  }
  await guidedTurn(userId, text, channel, runId, isEvent);
}

// ===================================================================================
// Claude mode
// ===================================================================================
async function claudeTurn(userId, text, channel, runId) {
  const user = db.getUser(userId);
  const ctx = { user, runId, channel };
  const context = `[context] channel=${channel}; today=${new Date().toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })}; ` +
    `profile=${JSON.stringify(publicProfile(user.profile))}; phone_saved=${Boolean(user.phone)}`;
  db.appendLlm(userId, "user", [{ type: "text", text }, { type: "text", text: context }]);

  for (let i = 0; i < 10; i++) {
    const messages = mergeTurns(db.getLlm(userId));
    const response = await callClaude(messages);
    db.logEvent(userId, runId, "llm_response", {
      stop: response.stop_reason, model: response.model,
      tools: response.content.filter((b) => b.type === "tool_use").map((b) => b.name),
      usage: { in: response.usage?.input_tokens, out: response.usage?.output_tokens, cache_read: response.usage?.cache_read_input_tokens },
    });

    if (response.stop_reason === "refusal") {
      db.addChat(userId, "agent", "Maaf kijiye, main is baat mein madad nahi kar sakta. Main aap ka case ek insani volunteer ko de raha hoon.");
      await runTool("escalate_to_volunteer", { reason: "Model declined the request", urgency: "normal" }, ctx);
      // Keep history valid: record a plain assistant turn instead of the refused one.
      db.appendLlm(userId, "assistant", [{ type: "text", text: "(declined; handed to a volunteer)" }]);
      return;
    }

    db.appendLlm(userId, "assistant", response.content); // raw blocks, unchanged (thinking included)
    for (const b of response.content) {
      if (b.type === "text" && b.text.trim()) db.addChat(userId, "agent", b.text.trim());
    }

    const calls = response.content.filter((b) => b.type === "tool_use");
    if (response.stop_reason === "pause_turn") continue;
    if (!calls.length) return;

    const results = [];
    for (const c of calls) {
      db.logEvent(userId, runId, "tool_call", { name: c.name, input: redact(c.input) });
      const r = await runTool(c.name, c.input || {}, ctx);
      db.logEvent(userId, runId, "tool_result", { name: c.name, isError: r.isError, preview: r.content.slice(0, 300) });
      results.push({ type: "tool_result", tool_use_id: c.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    db.appendLlm(userId, "user", results);
    if (response.stop_reason === "max_tokens") continue;
  }
  db.logEvent(userId, runId, "loop_limit", {});
}

async function callClaude(messages) {
  const params = {
    model: config.model,
    max_tokens: 4000,
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    tools: TOOL_DEFS.map((t) => ({ ...t, strict: true })),
    tool_choice: { type: "auto" },
    thinking: { type: "adaptive" },
    output_config: { effort: config.effort },
    messages,
  };
  if (useFallbacksBeta) {
    try {
      return await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
    } catch (e) {
      if (e?.status !== 400) throw e;
      console.warn("[agent] fallbacks beta rejected; continuing without it:", e.message);
      useFallbacksBeta = false;
    }
  }
  return client.messages.create(params);
}

/** The API wants alternating roles; merge any consecutive same-role turns (e.g. after a failed call). */
function mergeTurns(msgs) {
  const out = [];
  for (const m of msgs) {
    const content = typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = last.content.concat(content);
    else out.push({ role: m.role, content: [...content] });
  }
  // A dangling assistant tool_use without results (crash mid-turn) would 400: drop it.
  const last = out[out.length - 1];
  if (last?.role === "assistant" && last.content.some((b) => b.type === "tool_use")) out.pop();
  return out;
}

function publicProfile(p) {
  return Object.fromEntries(Object.entries(p || {}).filter(([k]) => !k.startsWith("_")));
}

function redact(input) {
  const s = JSON.stringify(input || {});
  return JSON.parse(s.replace(/\d{5}-?\d{7}-?\d/g, (m) => m.slice(0, 5) + "*******" + m.slice(-1)).replace(/(\+?92|0)3\d{9}/g, "03*******"));
}

// ===================================================================================
// Guided mode (no LLM): same tools, fixed flow.
// ===================================================================================
const ENUM_WORDS = {
  province: {
    punjab: ["punjab", "panjab", "lahore", "pindi", "rawalpindi", "multan", "faisalabad", "پنجاب"],
    sindh: ["sindh", "sind", "karachi", "hyderabad", "sukkur", "سندھ"],
    kp: ["kp", "kpk", "khyber", "pakhtunkhwa", "peshawar", "mardan", "swat", "nowshera", "خیبر"],
    balochistan: ["balochistan", "baluchistan", "quetta", "بلوچستان"],
    islamabad: ["islamabad", "ict", "اسلام آباد"],
    ajk: ["ajk", "azad", "kashmir", "muzaffarabad", "کشمیر"],
    gb: ["gb", "gilgit", "baltistan", "گلگت"],
  },
  applicant_gender: { female: ["female", "aurat", "khatoon", "khatun", "woman", "lady", "عورت", "خاتون"], male: ["male", "mard", "man", "مرد"] },
  marital_status: { married: ["married", "shadi shuda"], widowed: ["widow", "bewah", "بیوہ"], divorced: ["divorced", "talaq"], single: ["single", "kunwara", "ghair shadi"] },
  in_nser_survey: { yes: ["yes", "haan", "han", "ji", "ہاں"], no: ["no", "nahi", "nahin", "نہیں"], unknown: ["pata nahi", "maloom nahi", "unknown", "معلوم نہیں", "pata"] },
  receives_kafaalat: { yes: ["yes", "haan", "han", "ji", "ہاں"], no: ["no", "nahi", "nahin", "نہیں"], unknown: ["pata nahi", "maloom nahi", "unknown", "معلوم نہیں", "pata"] },
};

function parseAnswer(field, text) {
  const t = text.toLowerCase().trim();
  const f = PROFILE_FIELDS[field];
  if (f.type === "enum" && ENUM_WORDS[field]) {
    // check "unknown" phrases before plain no/yes ("pata nahi" contains "nahi")
    const entries = Object.entries(ENUM_WORDS[field]).sort((a, b) => (b[0] === "unknown") - (a[0] === "unknown"));
    for (const [val, words] of entries) if (words.some((w) => t === w || t.includes(w))) return coerceField(field, val);
  }
  if (f.type === "bool") {
    if (/\b(nahi|nahin|no|na)\b|نہیں/.test(t)) return { ok: true, value: false };
    if (/\b(haan|han|ha|ji|jee|yes)\b|ہاں|جی/.test(t)) return { ok: true, value: true };
  }
  if (f.type === "int") {
    if (/^(nahi|nahin|koi nahi|none|no|zero|ek bhi nahi)$/.test(t)) return coerceField(field, 0);
    const m = t.replace(/,/g, "").match(/\d+(\.\d+)?/);
    if (!m) return { ok: false };
    let n = Number(m[0]);
    if (/(hazar|hazaar|thousand|k\b|ہزار)/.test(t) && n < 1000) n *= 1000;
    if (/(lakh|lac|لاکھ)/.test(t) && n < 100) n *= 100000;
    return coerceField(field, n);
  }
  return coerceField(field, t);
}

function optionsFor(field) {
  const f = PROFILE_FIELDS[field];
  if (f.type === "bool") return [{ label: "Haan", value: "yes" }, { label: "Nahi", value: "no" }];
  const labels = {
    province: { punjab: "Punjab", sindh: "Sindh", kp: "Khyber Pakhtunkhwa", balochistan: "Balochistan", islamabad: "Islamabad", ajk: "Azad Kashmir", gb: "Gilgit-Baltistan" },
    applicant_gender: { female: "Khatoon", male: "Mard" },
    marital_status: { married: "Shadi shuda", widowed: "Bewah", divorced: "Talaq yafta", single: "Ghair shadi shuda" },
    in_nser_survey: { yes: "Haan", no: "Nahi", unknown: "Pata nahi" },
    receives_kafaalat: { yes: "Haan", no: "Nahi", unknown: "Pata nahi" },
  };
  if (f.type === "enum") return f.values.map((v) => ({ label: labels[field]?.[v] || v, value: v }));
  if (field === "household_size") return ["2", "4", "6", "8", "10"].map((v) => ({ label: v, value: v }));
  if (field === "monthly_income") return [["10,000 se kam", "8000"], ["10-25 hazar", "18000"], ["25-45 hazar", "35000"], ["45-80 hazar", "60000"], ["80 hazar se zyada", "100000"]].map(([l, v]) => ({ label: l, value: v }));
  if (field === "children_school_age") return ["0", "1", "2", "3", "4", "5"].map((v) => ({ label: v, value: v }));
  return [];
}

const GUIDED_STEPS = ["Ghar ke baare mein sawalat", "Schemes ki jaanch", "Kaghzaat ki list", "8171 se asal status", "Yaad-dihani SMS"];

async function guidedTurn(userId, text, channel, runId, isEvent) {
  const user = db.getUser(userId);
  const ctx = { user, runId, channel };
  const say = (t, meta) => db.addChat(userId, "agent", t, meta);
  const profile = { ...user.profile };
  const stage = profile._stage || "questions";
  const setStage = (s, extra = {}) => { Object.assign(profile, { _stage: s }, extra); db.saveProfile(userId, profile); user.profile = profile; };
  const plan = (doneUpTo) => runTool("update_plan", { goal: "Aap ke liye sarkari imdad ka raasta", steps: GUIDED_STEPS.map((s, i) => ({ text: s, status: i < doneUpTo ? "done" : i === doneUpTo ? "doing" : "todo" })) }, ctx);

  if (isEvent) {
    const e = text.replace("[EVENT] ", "");
    if (/BISP replied/i.test(e)) {
      say("8171 (BISP) ka jawab aa gaya hai — upar dekhein. Yeh sarkari jawab hai. Agar jawab samajh na aaye ya ghalat lage, apne CNIC aur B-forms ke sath BISP Tehsil daftar jayein.");
      await plan(4);
      if (user.channel === "sms") askReminder();
      else if (!user.phone) { setStage("awaiting_phone"); say("Kya main aap ko daftar jane ki yaad-dihani SMS kar doon? Apna mobile number likhein (03XXXXXXXXX), ya 'nahi' likhein.", { kind: "question", field: "other", options: [{ label: "Nahi, shukriya", value: "nahi" }] }); }
    } else if (/rejected/i.test(e)) { say("Theek hai, kuch nahi bheja gaya. Aap khud bhi apna CNIC 8171 par SMS kar sakti hain."); if (user.channel === "sms") askReminder(); }
    else if (/failed/i.test(e)) { say("SMS nahi ja saka. Main aap ka case volunteer ko de raha hoon."); await runTool("escalate_to_volunteer", { reason: "SMS action failed", urgency: "normal" }, ctx); }
    else if (/approved/i.test(e)) say("Shukriya. SMS bhej diya gaya hai. 8171 ka jawab aate hi main aap ko bataunga.");
    else if (/volunteer/i.test(e)) say("Volunteer ka jawab upar hai.");
    return;
  }

  const t = text.toLowerCase();
  if (/(paise|fee|pin|otp).*(mang|maang|diye|de do|bhejo)|(mang|maang).*(paise|pin)/.test(t)) {
    say("Khabardar: BISP kabhi paise ya PIN nahi mangta. Yeh fraud ho sakta hai. Main aap ka case volunteer ko de raha hoon.");
    await runTool("escalate_to_volunteer", { reason: "User reports being asked for money/PIN", urgency: "urgent" }, ctx);
    return;
  }
  if (/(insaan|insan|volunteer|banda|person|human)\b/.test(t) && /(baat|madad|chahiye|help)/.test(t)) {
    await runTool("escalate_to_volunteer", { reason: "User asked for a person", urgency: "normal" }, ctx);
    say("Theek hai, ek volunteer jald aap se rabta karega.");
    return;
  }

  // Over SMS we already have the number, so the reminder is a simple HAAN / NAHI.
  const askReminder = () => { setStage("awaiting_reminder"); say("Kya kal subah daftar jane ki yaad-dihani SMS bhejoon? HAAN ya NAHI likhein."); };
  if (stage === "awaiting_reminder") {
    if (/^(haan?|han|ha|ji|jee|yes|y)\b/i.test(t.trim())) {
      await runTool("schedule_reminder", { text: "BISP Tehsil daftar jana hai. CNIC aur bachon ke B-form sath le jayein. Registration muft hai.", days_from_now: 1, hour_24: 9 }, ctx);
      say("Theek hai. MENU likh kar kisi bhi scheme ki tafseel le sakte hain.");
    } else say("Theek hai. MENU likh kar kisi bhi scheme ki tafseel le sakte hain. Allah aap ki madad kare.");
    setStage("done");
    return;
  }

  if (stage === "awaiting_cnic") {
    const cnic = normalizeCnic(text);
    if (cnic) {
      await runTool("request_bisp_status_check", { cnic, why: "8171 hi asal faisla batata hai ke aap ka naam programme mein hai ya nahi." }, ctx);
      if (channel !== "sms") say("Main sirf tab bhejunga jab aap 'Haan, bhej dein' dabayengi.");
      setStage("awaiting_approval");
      return;
    }
    if (/(nahi|no|abhi nahi|baad)/.test(t) && channel === "sms") { askReminder(); return; }
    if (/(nahi|no|abhi nahi|baad)/.test(t)) { setStage("awaiting_phone"); say("Koi baat nahi. Aap kabhi bhi khud CNIC 8171 par SMS kar sakti hain. Kya main daftar jane ki yaad-dihani SMS kar doon? Mobile number likhein ya 'nahi'."); return; }
    say("CNIC ke 13 hindsay likhein (jaise 35202-1234567-8), ya 'abhi nahi' likhein.");
    return;
  }

  if (stage === "awaiting_phone" || stage === "awaiting_approval") {
    const phone = normalizePhone(text);
    if (phone) {
      await runTool("save_phone", { phone }, ctx);
      await runTool("schedule_reminder", { text: "Kal BISP Tehsil daftar jana hai. CNIC aur bachon ke B-form sath le jayein. Registration muft hai.", days_from_now: 1, hour_24: 9 }, ctx);
      await runTool("send_checklist_sms", {}, ctx);
      say("Yaad-dihani set ho gayi. Kya kaghzaat ki list bhi SMS kar doon? Upar 'Haan' dabayein.");
      setStage("done");
      return;
    }
    if (/(nahi|no)/.test(t)) { setStage("done"); say("Theek hai. Upar di gayi list ke sath daftar jayein. Allah aap ki madad kare."); return; }
    if (stage === "awaiting_approval") { say("Upar wale sawal par 'Haan' ya 'Nahi' dabayein. Yaad-dihani ke liye apna mobile number bhi likh sakti hain."); return; }
    say("Mobile number 03XXXXXXXXX ki shakal mein likhein, ya 'nahi'.");
    return;
  }

  // ---- questions stage ----
  if (!profile._started) {
    profile._started = true;
    db.saveProfile(userId, profile);
    await plan(0);
    say("Assalam-o-Alaikum! Main Haq Dost hoon. Main chand aasaan sawal poochh kar bataunga ke aap ke ghar ke liye kaun si sarkari imdad check karni chahiye, aur kaun se kaghzaat chahiye. Aap ka data mehfooz rahega.");
  } else if (profile._asking) {
    const r = parseAnswer(profile._asking, text);
    if (r.ok) { await runTool("save_answers", { answers: [{ field: profile._asking, value: String(r.value === true ? "yes" : r.value === false ? "no" : r.value) }] }, ctx); Object.assign(profile, db.getUser(userId).profile); }
    else { askField(userId, profile._asking, true); return; }
  }

  const next = nextQuestions(profile)[0];
  if (next) {
    profile._asking = next;
    db.saveProfile(userId, profile);
    askField(userId, next, false);
    return;
  }

  // all answered
  delete profile._asking;
  db.saveProfile(userId, profile);
  await plan(1);
  await runTool("screen_schemes", {}, ctx);
  await runTool("build_checklist", {}, ctx);
  await plan(3);
  const res = screen(profile);
  const kaf = res.find((r) => r.id === "kafaalat");
  if (["worth_checking"].includes(kaf.status) || profile.in_nser_survey !== "yes") {
    setStage("awaiting_cnic");
    say("Sab se pakka jawab BISP ki 8171 service deti hai. Agar aap chahein to main ghar ki khatoon ka CNIC 8171 par SMS kar ke asal status mangwa sakta hoon. CNIC ke 13 hindsay likhein, ya ABHI NAHI.", { kind: "question", field: "other", options: [{ label: "Abhi nahi", value: "abhi nahi" }] });
  } else if (channel === "sms") askReminder();
  else {
    setStage("awaiting_phone");
    say("Kya main daftar jane ki yaad-dihani SMS kar doon? Apna mobile number likhein (03XXXXXXXXX), ya 'nahi'.", { kind: "question", field: "other", options: [{ label: "Nahi, shukriya", value: "nahi" }] });
  }
}

function askField(userId, field, retry) {
  const f = PROFILE_FIELDS[field];
  const prefix = retry ? "Maaf kijiye, samajh nahi aaya. " : "";
  db.addChat(userId, "agent", prefix + f.q_ur, { kind: "question", field, options: optionsFor(field) });
}

export { SAFETY_NOTE_UR, pktTime };
