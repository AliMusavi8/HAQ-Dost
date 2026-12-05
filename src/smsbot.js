// SMS-first interface. A family texts the gateway phone; everything happens over SMS.
// Deterministic on purpose: keywords and numbered replies work on any phone and never hallucinate.
import * as db from "./db.js";
import { sendSms } from "./sms.js";
import { handleUserMessage } from "./agent.js";
import { decide } from "./actions.js";
import { runTool } from "./tools.js";
import { SCHEMES, DOCS, PROFILE_FIELDS, PROVINCE_NAME, LAST_REVIEWED, detectProvince, regionSchemes } from "./schemes.js";
import { normalizePhone, normalizeCnic, randomId } from "./crypto.js";
import { config } from "./config.js";

const MENU = `Haq Dost (muft sarkari imdad rehnuma). Jawab mein likhein:
CHECK = apne ghar ki jaanch
HAQ <shehar> = apne ilaqe ki schemes
1 BISP SURVEY
2 KAFAALAT
3 TALEEMI WAZAIF
4 NASHONUMA
5 SEHAT CARD
6 SCHOLARSHIP
VOLUNTEER = insaan se madad
STOP = data mitayein`;

const TOPICS = [
  ["nser", "1", /^(bisp\s*)?survey$|^nser$|^registration$/],
  ["kafaalat", "2", /kafa+lat|^bisp$/],
  ["taleemi", "3", /taleem|wazaif|wazifa/],
  ["nashonuma", "4", /nasho\s*numa|nashonuma/],
  ["sehat", "5", /sehat|health\s*card/],
  ["bus", "6", /scholarship|university/],
];

export function schemeSms(id) {
  const s = SCHEMES[id];
  return [
    `${s.name_ur}\n${s.what_ur}`,
    `Kaghzaat: ${s.documents.map((d) => DOCS[d].ur).join(", ")}\nTareeqa: ${s.how_ur}\nApni jaanch ke liye CHECK likhein. BISP kabhi paise nahi mangta.`,
  ];
}

// Short one-liners for the region list. Same labels and numbers as MENU. No money amounts.
const REGION_LINES = {
  nser: ["BISP SURVEY", "pehla qadam"],
  kafaalat: ["KAFAALAT", "kam aamdani wali khawateen ko naqad imdad"],
  taleemi: ["TALEEMI WAZAIF", "school jane wale bachon ka wazifa"],
  nashonuma: ["NASHONUMA", "hamla aur 2 saal se chhote bachon ki ghiza"],
  sehat: ["SEHAT CARD", "muft hospital ilaj"],
  bus: ["SCHOLARSHIP", "sarkari university ke talib-e-ilm"],
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Scheme list for a province, sent after "HAQ <place>". Numbers match MENU so replies like "5" still work. */
export function regionSms(province, place) {
  const pname = PROVINCE_NAME[province];
  const title = place && place.length <= 3 ? place.toUpperCase() : place?.replace(/\b\w/g, (c) => c.toUpperCase());
  const label = place && place.toLowerCase() !== pname.toLowerCase() ? `${title} (${pname})` : pname;
  const avail = regionSchemes(province);
  const lines = TOPICS.filter(([id]) => avail.includes(id)).map(([id, num]) => {
    const [name, desc] = REGION_LINES[id];
    const note = id === "sehat" && province === "punjab" ? " (pehle confirm karein)" : "";
    return `${num} ${name} - ${desc}${note}`;
  });
  const [y, m, d] = LAST_REVIEWED.split("-");
  return [
    `${label} ke liye sarkari schemes:`,
    ...lines,
    `Tafseel ke liye number bhejein. Apni jaanch: CHECK. Fehrist ${Number(d)} ${MONTHS[Number(m) - 1]} ${y} ko check ki gayi.`,
  ].join("\n");
}

// ---------- safety rails: this is a real SIM in a real phone ----------
const seen = new Map();   // webhook retries
const sent = new Map();   // per-number reply budget
const allow = (process.env.SMS_ALLOWLIST || "").split(",").map(normalizePhone).filter(Boolean);
const HOURLY_LIMIT = Number(process.env.SMS_HOURLY_LIMIT || 30);

export function isDuplicate(key) {
  const t = Date.now();
  for (const [k, v] of seen) if (t - v > 600000) seen.delete(k);
  if (seen.has(key)) return true;
  seen.set(key, t);
  return false;
}

function budget(phone, n) {
  const t = Date.now();
  const arr = (sent.get(phone) || []).filter((x) => t - x < 3600000);
  if (arr.length + n > HOURLY_LIMIT) { sent.set(phone, arr); return false; }
  for (let i = 0; i < n; i++) arr.push(t);
  sent.set(phone, arr);
  return true;
}

/** Split on line/word boundaries so nothing is ever cut off. */
export function chunk(text, max = 440) {
  const out = [];
  let rest = String(text).trim();
  while (rest.length > max) {
    let i = rest.lastIndexOf("\n", max);
    if (i < max * 0.5) i = rest.lastIndexOf(" ", max);
    if (i <= 0) i = max;
    out.push(rest.slice(0, i).trim());
    rest = rest.slice(i).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export async function reply(userId, phone, messages) {
  const parts = [messages].flat().filter(Boolean).flatMap((m) => chunk(m));
  if (!parts.length) return;
  if (!budget(phone, parts.length)) { db.logEvent(userId, null, "sms_rate_limited", {}); return; }
  for (const p of parts) {
    const r = await sendSms(userId, phone, p, "reply");
    if (!r.ok) { db.logEvent(userId, null, "sms_failed", { error: r.error }); break; }
  }
}

/** Turn chat entries into as few readable SMS as possible. */
export function renderForSms(entries) {
  const parts = [];
  const hasApproval = entries.some((e) => e.meta?.kind === "approval");
  for (const e of entries) {
    const m = e.meta || {};
    if (e.sender === "user" || e.sender === "event") continue;
    if (m.kind === "question") {
      const type = PROFILE_FIELDS[m.field]?.type;
      if (type === "enum" || type === "bool") parts.push(`${e.text}\n${m.options.map((o, i) => `${i + 1}) ${o.label}`).join("\n")}\n(number bhejein)`);
      else if (type === "int") parts.push(`${e.text}\n(sirf number likhein)`);
      else parts.push(e.text);
    } else if (m.kind === "screening") {
      const good = m.results.filter((r) => ["worth_checking", "first_step", "enrolled"].includes(r.status));
      parts.push("Jaanch ka nateeja:\n" + good.map((r) => `- ${r.name_ur.split(" (")[0]}: ${r.status === "enrolled" ? "aap shamil hain" : r.status === "first_step" ? "pehla qadam" : "check karein"}`).join("\n"));
    } else if (m.kind === "checklist") {
      parts.push("Kaghzaat sath le jayein:\n" + m.documents_ur.map((d) => `- ${d}`).join("\n") + "\nBISP kabhi paise nahi mangta.");
    } else if (m.kind === "approval") parts.push(`Ijazat chahiye: ${m.summary}.\nBhejne ke liye HAAN, rokne ke liye NAHI likhein.`);
    else if (m.kind === "reminder") parts.push(`Yaad-dihani set: ${m.text}`);
    else if (m.kind === "handoff") parts.push("Aap ka case insani volunteer ko de diya gaya. Emergency mein 1122.");
    else if (e.sender === "volunteer") parts.push(`Volunteer: ${e.text}`);
    else if (e.text && !(hasApproval && /dabayengi/.test(e.text))) parts.push(e.text);
  }
  return parts;
}

const YES = /^(haan?|han|ha|ji|jee|yes|y|ہاں)\.?$/i;
const NO = /^(nahi+n?|no|n|na|نہیں)\.?$/i;

/** Entry point for every SMS from a person (not from 8171). */
export async function handleCitizenSms(from, raw) {
  const phone = normalizePhone(from);
  if (!phone) return { ignored: "not a mobile number" };          // banks, adverts, short codes
  if (allow.length && !allow.includes(phone)) return { ignored: "not on allowlist" };

  let u = db.findUserByPhone(phone);
  const original = String(raw).trim().slice(0, 500);
  const startsHaq = /^haq(\s*dost)?\b/i.test(original);
  // A number we have never seen must opt in with HAQ, so personal texts are never auto-answered.
  if ((!u || u.channel !== "sms") && !startsHaq) return { ignored: "no HAQ keyword" };
  const body = original.replace(/^haq(\s*dost)?\b[\s:,-]*/i, "").trim();
  const low = body.toLowerCase();

  if (!u) u = db.createUser("sms", phone);
  db.touchUser(u.id);
  const say = (m) => reply(u.id, phone, m);
  db.logEvent(u.id, null, "sms_in", { chars: original.length });

  if (/^(stop|delete|mita ?dein|band)$/i.test(low)) {
    await say("Aap ka sara data mita diya gaya. Dobara shuru karne ke liye HAQ likhein.");
    db.deleteUser(u.id);
    return { handled: "deleted" };
  }

  const pending = db.listActions({ userId: u.id, status: "pending" }).find((a) => a.type !== "volunteer_help");
  if (pending && (YES.test(low) || NO.test(low))) {
    await decide(pending.id, YES.test(low), "user");
    return { handled: "decision" };
  }

  if (/volunteer|insaan|insan|emergency|fraud|paise mang/i.test(low)) {
    await runTool("escalate_to_volunteer", { reason: `SMS: ${body.slice(0, 150)}`, urgency: /emergency|fraud|paise/i.test(low) ? "urgent" : "normal" }, { user: u, runId: randomId(6) });
    await say("Aap ka case insani volunteer ko de diya gaya. BISP kabhi paise ya PIN nahi mangta. Emergency mein 1122.");
    return { handled: "handoff" };
  }

  if (!low || /^(salam|assalam.*|hi|hello|menu|help|madad|info|0)$/i.test(low)) { await say(MENU); return { handled: "menu" }; }

  if (/^(check|jaanch|start|shuru)$/i.test(low)) {
    // Fresh screening, but keep the province the user already gave, so it is not asked again.
    db.saveProfile(u.id, u.profile.province ? { province: u.profile.province } : {});
    return agentTurn(u.id, phone, "shuru");
  }

  const profile = db.getUser(u.id).profile;
  const stage = profile._stage;
  const midFlow = profile._started && stage !== "done";

  if (!midFlow) {
    const region = detectProvince(body);
    if (region) {
      db.saveProfile(u.id, { ...profile, province: region.province });
      await say(regionSms(region.province, region.place));
      return { handled: "region" };
    }
    const topic = TOPICS.find(([, num, re]) => low === num || re.test(low));
    if (topic) { await say(schemeSms(topic[0])); return { handled: "details" }; }
    await say(MENU);
    return { handled: "menu" };
  }

  // Mid-screening: a scheme name still gets its details (digits stay as answers).
  const named = TOPICS.find(([, , re]) => re.test(low));
  if (named) { await say(schemeSms(named[0])); return { handled: "details" }; }

  // Numbered reply to a choice question -> its value.
  let text = body;
  const last = db.getChat(u.id).reverse().find((c) => c.sender === "agent" && c.meta?.kind === "question");
  const type = PROFILE_FIELDS[last?.meta?.field]?.type;
  if ((type === "enum" || type === "bool") && /^\d$/.test(low) && last.meta.options?.[Number(low) - 1]) text = last.meta.options[Number(low) - 1].value;

  if (stage === "awaiting_cnic" && !normalizeCnic(text) && !/(nahi|no|abhi|baad)/i.test(text)) {
    await say("CNIC ke 13 hindsay bhejein, ya ABHI NAHI likhein.");
    return { handled: "cnic_retry" };
  }
  return agentTurn(u.id, phone, text);
}

async function agentTurn(userId, phone, text) {
  const entries = await handleUserMessage(userId, text, "sms");
  await reply(userId, phone, renderForSms(entries));
  return { handled: "agent" };
}

export const SMS_MENU = MENU;
export const gatewayInfo = () => ({ allowlist: allow.length, hourlyLimit: HOURLY_LIMIT, mode: config.sms.mode });
