#!/usr/bin/env node
// Builds docs/data.json, the only data the GitHub Pages site needs.
// Run: npm run site:data
//
// src/schemes.js is pure and imported directly. src/smsbot.js is not importable here (it opens
// the database and reads config on import), so the wording the bot sends is mirrored below.
// Every mirrored string is checked verbatim against smsbot.js, and the export fails if the bot's
// wording changes, so the browser simulator cannot drift silently.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SCHEMES, DOCS, PLACES, PROVINCE_NAME, LAST_REVIEWED, SAFETY_NOTE_EN, SAFETY_NOTE_UR, regionSchemes,
} from "../src/schemes.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOT_SRC = fs.readFileSync(path.join(ROOT, "src", "smsbot.js"), "utf8");
const OUT = path.join(ROOT, "docs", "data.json");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Literal lines of the MENU template in smsbot.js.
const MENU = [
  "Haq Dost (muft sarkari imdad rehnuma). Jawab mein likhein:",
  "CHECK = apne ghar ki jaanch",
  "HAQ <shehar> = apne ilaqe ki schemes",
  "1 BISP SURVEY",
  "2 KAFAALAT",
  "3 TALEEMI WAZAIF",
  "4 NASHONUMA",
  "5 SEHAT CARD",
  "6 SCHOLARSHIP",
  "VOLUNTEER = insaan se madad",
  "STOP = data mitayein",
];

// REGION_LINES in smsbot.js: one-liners for the "HAQ <shehar>" list.
const REGION_LINES = {
  nser: { name: "BISP SURVEY", desc: "pehla qadam" },
  kafaalat: { name: "KAFAALAT", desc: "kam aamdani wali khawateen ko naqad imdad" },
  taleemi: { name: "TALEEMI WAZAIF", desc: "school jane wale bachon ka wazifa" },
  nashonuma: { name: "NASHONUMA", desc: "hamla aur 2 saal se chhote bachon ki ghiza" },
  sehat: { name: "SEHAT CARD", desc: "muft hospital ilaj" },
  bus: { name: "SCHOLARSHIP", desc: "sarkari university ke talib-e-ilm" },
};

// TOPICS in smsbot.js: which words or numbers open a scheme's details.
const TOPICS = [
  { id: "nser", num: "1", re: /^(bisp\s*)?survey$|^nser$|^registration$/ },
  { id: "kafaalat", num: "2", re: /kafa+lat|^bisp$/ },
  { id: "taleemi", num: "3", re: /taleem|wazaif|wazifa/ },
  { id: "nashonuma", num: "4", re: /nasho\s*numa|nashonuma/ },
  { id: "sehat", num: "5", re: /sehat|health\s*card/ },
  { id: "bus", num: "6", re: /scholarship|university/ },
];

// Regexes the bot uses to route a message.
const PATTERNS = {
  haq: /^haq(\s*dost)?\b[\s:,-]*/i,
  stop: /^(stop|delete|mita ?dein|band)$/i,
  handoff: /volunteer|insaan|insan|emergency|fraud|paise mang/i,
  menu: /^(salam|assalam.*|hi|hello|menu|help|madad|info|0)$/i,
  check: /^(check|jaanch|start|shuru)$/i,
};

// Reply strings in smsbot.js.
const STRINGS = {
  regionHeader: "ke liye sarkari schemes:",
  regionFooter: "Tafseel ke liye number bhejein. Apni jaanch: CHECK. Fehrist",
  sehatPunjabNote: " (pehle confirm karein)",
  detailsFooter: "Apni jaanch ke liye CHECK likhein. BISP kabhi paise nahi mangta.",
  stopReply: "Aap ka sara data mita diya gaya. Dobara shuru karne ke liye HAQ likhein.",
  handoffReply: "Aap ka case insani volunteer ko de diya gaya. BISP kabhi paise ya PIN nahi mangta. Emergency mein 1122.",
};

// ---- Drift check: every mirrored piece must still appear in the bot's source ----
const drift = [];
const mirror = (label, ok) => { if (!ok) drift.push(label); };
for (const line of MENU) mirror(`MENU line "${line}"`, BOT_SRC.includes(line));
for (const [id, { name, desc }] of Object.entries(REGION_LINES)) mirror(`REGION_LINES ${id}`, BOT_SRC.includes(`"${name}", "${desc}"`));
for (const t of TOPICS) mirror(`TOPICS ${t.id}`, BOT_SRC.includes(`/${t.re.source}/`));
for (const [k, re] of Object.entries(PATTERNS)) mirror(`PATTERNS ${k}`, BOT_SRC.includes(`/${re.source}/${re.flags}`));
for (const [k, v] of Object.entries(STRINGS)) mirror(`STRINGS ${k}`, BOT_SRC.includes(v));
mirror("MONTHS", BOT_SRC.includes(`[${MONTHS.map((m) => `"${m}"`).join(", ")}]`));
if (drift.length) {
  console.error("smsbot.js no longer matches the mirrored wording. Update scripts/export-site-data.mjs:");
  for (const d of drift) console.error("  - " + d);
  process.exit(1);
}

// ---- Consistency: ids must exist ----
const schemeIds = Object.keys(SCHEMES);
for (const id of ["nser", "kafaalat", "taleemi", "nashonuma", "sehat", "bus"]) {
  if (!schemeIds.includes(id)) throw new Error(`scheme ${id} missing from SCHEMES`);
}
for (const p of Object.keys(PLACES)) if (!(p in PROVINCE_NAME)) throw new Error(`PLACES has unknown province ${p}`);

// ---- Build ----
const [y, m, d] = LAST_REVIEWED.split("-");
const data = {
  lastReviewed: LAST_REVIEWED,
  lastReviewedLabel: `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`,
  provinces: PROVINCE_NAME,
  places: PLACES,
  regions: Object.fromEntries(Object.keys(PROVINCE_NAME).map((p) => [p, regionSchemes(p)])),
  schemes: Object.entries(SCHEMES).map(([id, s]) => ({
    id,
    name_en: s.name_en,
    name_ur: s.name_ur,
    what_en: s.what_en,
    what_ur: s.what_ur,
    documents: s.documents.map((k) => ({ key: k, en: DOCS[k].en, ur: DOCS[k].ur })),
    how_en: s.how_en,
    how_ur: s.how_ur,
    official: s.official ?? null,
  })),
  sms: {
    menu: MENU,
    regionLines: REGION_LINES,
    topics: TOPICS.map((t) => ({ id: t.id, num: t.num, pattern: t.re.source })),
    patterns: Object.fromEntries(Object.entries(PATTERNS).map(([k, re]) => [k, { source: re.source, flags: re.flags }])),
    ...STRINGS,
  },
  // Simulator-only notes (not bot wording, so not drift-checked).
  simNotes: {
    checkLive: "Poori jaanch live Haq Dost service par chalti hai. Yeh simulator sirf menu, schemes aur documents dikhata hai.",
    checkNoLive: "Poori jaanch live Haq Dost service par chalti hai. Live app ka link jald shamil hoga.",
  },
  safety: { en: SAFETY_NOTE_EN, ur: SAFETY_NOTE_UR },
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n");
const bytes = fs.statSync(OUT).size;
console.log(`wrote ${path.relative(ROOT, OUT)} (${bytes} bytes): ${data.schemes.length} schemes, ${Object.values(PLACES).flat().length} place words, lastReviewed ${LAST_REVIEWED}`);
