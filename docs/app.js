/* Haq Dost site: vanilla JS, no dependencies. Scheme data comes from data.json (npm run site:data). */
"use strict";

// ===== Settings: edit these =====
const HAQ_NUMBER = "0343-5486095";
const LIVE_APP_URL = "https://haq-dost.onrender.com";
const LANG_KEY = "haqdost.lang";    // localStorage key for the Roman Urdu / English choice

// ===== Chrome strings (UI language). HTML holds the English default; this is the source for both. =====
// I18N-START
const T = {
  skip: { en: "Skip to content", ur: "Mawad par jayein" },
  lang_btn: { en: "Roman Urdu", ur: "English" },
  nav_problem: { en: "Problem", ur: "Masla" },
  nav_how: { en: "How it works", ur: "Kaise kaam karta hai" },
  nav_near: { en: "Schemes near you", ur: "Aap ke qareeb schemes" },
  nav_sim: { en: "Simulator", ur: "Simulator" },
  nav_trust: { en: "Trust and approvals", ur: "Bharosa aur ijazat" },
  nav_visit: { en: "Office visits", ur: "Daftar ke chakkar" },
  nav_arch: { en: "Architecture", ur: "Dhancha" },
  cta_eyebrow: { en: "Any phone. No internet. No app.", ur: "Koi bhi phone. Internet nahi. App nahi." },
  cta_text: { en: "Text", ur: "Bhejein" },
  cta_city: { en: "your city", ur: "apka shehar" },
  cta_to: { en: "to", ur: "ko" },
  cta_sms_link: { en: "Text it from your phone", ur: "Apne phone se SMS karein" },
  cta_sim: { en: "Try the simulator", ur: "Simulator try karein" },
  cta_near: { en: "Schemes near you", ur: "Aap ke qareeb schemes" },
  cta_live: { en: "Open the live app", ur: "Live app kholen" },
  hero_tagline: { en: "One SMS. The right office. The right papers.", ur: "Ek SMS. Sahi daftar. Sahi kaghzaat." },
  hero_lede: { en: "A free SMS service for low-income families in Pakistan. It works on any phone, with no app and no internet.", ur: "Pakistan ke kam aamdani wale gharon ke liye muft SMS service. Kisi bhi phone par chalti hai, na app chahiye na internet." },
  hero_note: { en: "Haq Dost never asks for money or a PIN.", ur: "Haq Dost kabhi paise ya PIN nahi mangta." },
  problem_title: { en: "Why families get stuck", ur: "Ghar wale kyun atak jate hain" },
  problem_lede: { en: "Support exists. Finding the right piece of it is the hard part.", ur: "Madad maujood hai. Sahi hissa dhoondhna mushkil hai." },
  p1_title: { en: "Which scheme?", ur: "Kaunsi scheme?" },
  p1_text: { en: "Six programmes, each with its own office and rules. Nothing tells a family which one applies to them.", ur: "Chhe programmes, har ek ka apna daftar aur usool. Kisi ko nahi batata ke kaunsa lagu hota hai." },
  p2_title: { en: "Which office?", ur: "Kaunsa daftar?" },
  p2_text: { en: "A Tehsil desk, a helpline, a web portal. Many trips end at the wrong counter.", ur: "Tehsil desk, helpline, web portal. Aksar chakkar ghalat counter par khatam hota hai." },
  p3_title: { en: "Which papers?", ur: "Kaunse kaghzaat?" },
  p3_text: { en: "A missing CNIC, B-Form or bill means another lost day and another fare paid.", ur: "CNIC, B-Form ya bill reh gaya to ek aur din zaya aur ek aur kiraya." },
  p4_title: { en: "Who can you trust?", ur: "Kis par bharosa karein?" },
  p4_text: { en: "Fake \"agents\" ask for Rs 2,000 to register you. Official registration is free.", ur: "Jaali \"agent\" registration ke liye Rs 2,000 mangte hain. Sarkari registration muft hai." },
  how_title: { en: "How it works", ur: "Kaise kaam karta hai" },
  how_lede: { en: "Four texts. No app, no internet, no login.", ur: "Chaar SMS. Na app, na internet, na login." },
  s1_title: { en: "Ask for your province", ur: "Apna soobah poochhein" },
  s1_text: { en: "Text HAQ and your city. You get the schemes for your province.", ur: "HAQ aur apna shehar likhein. Apne soobay ki schemes mil jayengi." },
  s2_title: { en: "Get the papers and the office", ur: "Kaghzaat aur daftar janein" },
  s2_text: { en: "Reply with a number. You get the documents to carry and where to go.", ur: "Number bhejein. Saath le jane wale kaghzaat aur jagah ka pata milega." },
  s3_title: { en: "Run a short check", ur: "Chhoti si jaanch karein" },
  s3_text: { en: "Text CHECK. A few questions, one at a time, with numbered answers. It says which schemes are worth checking.", ur: "CHECK likhein. Ek ek kar ke chand sawal, number se jawab. Batata hai kaunsi schemes check karne ke qabil hain." },
  s4_title: { en: "Approve before anything is sent", ur: "Bhejne se pehle ijazat" },
  s4_text: { en: "To get the real BISP status, the agent asks first. Your CNIC goes to the official 8171 service only after you reply HAAN.", ur: "Asal BISP status ke liye agent pehle poochhta hai. CNIC sarkari 8171 service ko sirf HAAN likhne ke baad jata hai." },
  sms_you: { en: "You", ur: "Aap" },
  sms_bot: { en: "Haq Dost", ur: "Haq Dost" },
  near_title: { en: "Schemes near you", ur: "Aap ke qareeb schemes" },
  near_lede: { en: "Type your city or province. We show the schemes that run there.", ur: "Apna shehar ya soobah likhein. Wahan chalne wali schemes dikhaenge." },
  near_label: { en: "City or province", ur: "Shehar ya soobah" },
  near_placeholder: { en: "e.g. Multan, Karachi, Quetta", ur: "masalan Multan, Karachi, Quetta" },
  near_go: { en: "Show schemes", ur: "Schemes dikhayein" },
  near_hint: { en: "Roman Urdu, English, or Urdu-script spelling all work.", ur: "Roman Urdu, English ya Urdu likhawat, sab chalti hai." },
  near_content_lang: { en: "Card language", ur: "Card ki zaban" },
  near_lang_ur: { en: "Roman Urdu", ur: "Roman Urdu" },
  near_lang_en: { en: "English", ur: "English" },
  near_empty: { en: "Type a city or province above to see its schemes.", ur: "Upar koi shehar ya soobah likhein, schemes nazar aayengi." },
  near_no_match: { en: "We could not find that place. Try Lahore, Karachi, Peshawar, Quetta or Islamabad.", ur: "Yeh jagah nahi mili. Lahore, Karachi, Peshawar, Quetta ya Islamabad try karein." },
  near_showing: { en: "Schemes for {province}", ur: "{province} ki schemes" },
  near_matched: { en: "Matched \"{place}\"", ur: "Mila: \"{place}\"" },
  near_checked: { en: "List checked on {date}. Confirm with 8171 or the official office.", ur: "Fehrist {date} ko check ki gayi. 8171 ya sarkari daftar se tasdeeq karein." },
  card_more: { en: "Documents, how to apply, official link", ur: "Kaghzaat, apply karne ka tareeqa, sarkari link" },
  card_docs: { en: "Documents to bring", ur: "Saath le jane wale kaghzaat" },
  card_how: { en: "How to apply", ur: "Apply kaise karein" },
  card_official: { en: "Official link", ur: "Sarkari link" },
  card_no_link: { en: "No web link listed. Ask at the district or Tehsil office.", ur: "Web link nahi hai. Zila ya Tehsil daftar se poochhein." },
  confirm_first: { en: "Confirm first", ur: "Pehle tasdeeq karein" },
  sim_title: { en: "Interactive SMS simulator", ur: "SMS simulator" },
  sim_lede: { en: "Try it here. Type HAQ Lahore, a number from 1 to 6, MENU or STOP.", ur: "Yahan try karein. HAQ Lahore, 1 se 6 tak number, MENU ya STOP likhein." },
  sim_banner: { en: "Simulator. Runs in your browser. No SMS is sent.", ur: "Simulator. Aap ke browser mein chalta hai. Koi SMS nahi bheja jata." },
  sim_note: { en: "The real service asks a few questions for CHECK. That runs on the live app, not on this page.", ur: "Asal service mein CHECK ke liye chand sawal poochhe jate hain. Woh live app par chalte hain, is page par nahi." },
  sim_phone_title: { en: "Haq Dost (SMS)", ur: "Haq Dost (SMS)" },
  sim_input_label: { en: "Type a message", ur: "Message likhein" },
  sim_placeholder: { en: "HAQ Lahore", ur: "HAQ Lahore" },
  sim_send: { en: "Send", ur: "Bhejein" },
  sim_stop_note: { en: "Simulator: nothing was stored, so there was nothing to delete.", ur: "Simulator: kuch save nahi hua tha, is liye mitana nahi para." },
  trust_title: { en: "The agent acts. A human approves what matters.", ur: "Agent kaam karta hai. Ahem faisle insaan ki haan se hote hain." },
  trust_lede: { en: "Each step is either safe to do alone or waits for a yes from a person.", ur: "Har qadam ya khud ho sakta hai, ya insaan ki haan ka intezar karta hai." },
  trust_col1: { en: "Agent does on its own", ur: "Agent khud karta hai" },
  trust_col2: { en: "Needs a human YES", ur: "Insaan ki HAAN chahiye" },
  t_r1_a: { en: "Asks one question at a time and saves the answers", ur: "Ek waqt mein ek sawal poochhta hai aur jawab save karta hai" },
  t_r1_b: { en: "Send the CNIC to 8171 (personal data to a third party)", ur: "CNIC 8171 ko bhejna (zaati data kisi aur ko)" },
  t_r2_a: { en: "Runs the screening and builds the document checklist", ur: "Jaanch chalata hai aur kaghzaat ki fehrist banata hai" },
  t_r2_b: { en: "Send the checklist SMS to the family", ur: "Fehrist wala SMS ghar wale ko bhejna" },
  t_r3_a: { en: "Schedules reminders to the family's own phone", ur: "Ghar wale ke apne phone par yaad-dihani set karta hai" },
  t_r3_b: { en: "A coordinator closes every hand-off to a volunteer", ur: "Volunteer ko diya har case coordinator band karta hai" },
  t_r4_a: { en: "Hands fraud, emergencies or confusion to a volunteer", ur: "Dhoka, emergency ya ulajhan volunteer ko deta hai" },
  t_r4_b: { en: "Only the family's own HAAN or button, or a coordinator, can approve. The model cannot approve its own actions.", ur: "Sirf ghar wale ka apna HAAN ya button, ya coordinator ijazat de sakta hai. Model apne aap ijazat nahi de sakta." },
  privacy_title: { en: "Privacy", ur: "Raazdari" },
  priv_1: { en: "CNIC, phone number and profile are encrypted at rest (AES-256-GCM).", ur: "CNIC, phone number aur profile save hone par encrypt hote hain (AES-256-GCM)." },
  priv_2: { en: "The CNIC is masked wherever it is shown or logged.", ur: "CNIC jahan bhi dikhaya ya log hota hai, wahan chupa diya jata hai." },
  priv_3: { en: "No accounts, no passwords. Sessions use an HttpOnly cookie.", ur: "Koi account nahi, koi password nahi. Session HttpOnly cookie se chalta hai." },
  priv_4: { en: "Send STOP and all of your data is deleted in one text.", ur: "STOP bhejein, to aap ka sara data ek SMS mein mit jata hai." },
  priv_5: { en: "Inactive data is purged after 30 days.", ur: "Be-istemal data 30 din baad saaf ho jata hai." },
  priv_6: { en: "The app never states cash amounts and never asks for money or a PIN.", ur: "App kabhi naqad raqam nahi batata aur kabhi paise ya PIN nahi mangta." },
  visit_title: { en: "What still needs an office visit", ur: "Daftar ka chakkar abhi bhi in kaamon ke liye hai" },
  visit_lede: { en: "Some steps need a person and a fingerprint. Haq Dost cannot do these by SMS, and it says so.", ur: "Kuch kaam insaan aur fingerprint se hote hain. Haq Dost ye SMS se nahi kar sakta, aur yeh saaf batata hai." },
  v1_title: { en: "NADRA CNIC and B-Form biometrics", ur: "NADRA CNIC aur B-Form ka biometric" },
  v1_text: { en: "Fingerprints and a photo are taken at a NADRA centre. A new CNIC or B-Form for a child cannot be done by text.", ur: "Fingerprint aur photo NADRA centre par lete hain. Naya CNIC ya bachay ka B-Form SMS se nahi banta." },
  v2_title: { en: "BISP NSER survey registration", ur: "BISP NSER survey registration" },
  v2_text: { en: "Registration is done in person at the BISP Tehsil office or registration desk. It is free.", ur: "Registration BISP Tehsil daftar ya registration desk par khud jaa kar hoti hai. Yeh muft hai." },
  v3_title: { en: "Cash collection with a fingerprint", ur: "Fingerprint se naqad wusooli" },
  v3_text: { en: "Where a payment is collected, the recipient is verified by fingerprint at the payment point.", ur: "Jahan payment milti hai, wahan payment point par fingerprint se tasdeeq hoti hai." },
  v4_title: { en: "Nashonuma health visits", ur: "Nashonuma sehat ke chakkar" },
  v4_text: { en: "Pregnancy and child-nutrition visits happen at a government health facility, on the schedule the centre gives.", ur: "Hamla aur bachon ki ghiza ke visits sarkari sehat markaz par hote hain, markaz ke diye waqt par." },
  visit_close: { en: "Haq Dost makes sure that one trip is the right trip.", ur: "Haq Dost yakeen dilata hai ke ek chakkar hi sahi chakkar ho." },
  arch_title: { en: "How it is built", ur: "Yeh kaise bana hai" },
  arch_lede: { en: "A basic phone talks to a gateway phone. The gateway is an ordinary Android phone with a SIM.", ur: "Ek aam phone gateway phone se baat karta hai. Gateway ek aam Android phone hai jis mein SIM hai." },
  n_family: { en: "Family phone", ur: "Ghar wale ka phone" },
  n_family_sub: { en: "Any phone. SMS only.", ur: "Koi bhi phone. Sirf SMS." },
  n_gateway: { en: "Gateway phone", ur: "Gateway phone" },
  n_gateway_sub: { en: "Android + SIM running SMS Gateway for Android", ur: "Android + SIM, SMS Gateway for Android chalti hai" },
  n_server: { en: "Haq Dost server", ur: "Haq Dost server" },
  n_rules: { en: "Rules engine: screens each scheme", ur: "Rules engine: har scheme ki jaanch" },
  n_queue: { en: "Approval queue: waits for a human YES", ur: "Ijazat ki qatar: insaan ki HAAN ka intezar" },
  n_db: { en: "Encrypted database (AES-256-GCM)", ur: "Encrypt shuda database (AES-256-GCM)" },
  n_8171: { en: "BISP 8171", ur: "BISP 8171" },
  n_8171_sub: { en: "Official status check, only after approval", ur: "Sarkari status check, sirf ijazat ke baad" },
  n_reminders: { en: "Reminders", ur: "Yaad-dihani" },
  n_reminders_sub: { en: "Visit reminders by SMS", ur: "Visit ki yaad-dihani SMS par" },
  n_coord: { en: "Coordinator dashboard", ur: "Coordinator dashboard" },
  n_coord_sub: { en: "Volunteers see the queue and close hand-offs", ur: "Volunteer qatar dekhte hain aur case band karte hain" },
  arch_caption: { en: "Every step is logged. Replies from 8171 come back by webhook and are explained in plain words.", ur: "Har qadam log hota hai. 8171 ka jawab webhook se wapas aata hai aur aasan zaban mein samjhaya jata hai." },
  foot_event: { en: "Softcom '27 Hackathon · ACM GIKI", ur: "Softcom '27 Hackathon · ACM GIKI" },
  foot_inspired: { en: "Inspired by mRelief (YC W16), which does this for US food benefits by SMS.", ur: "mRelief (YC W16) se inspiration li gayi, jo America mein khane ke faide SMS se dilata hai." },
  foot_disclaimer: { en: "An independent hackathon project. It is not BISP, NADRA or any government service, and it uses no government logos.", ur: "Ek azad hackathon project. Yeh BISP, NADRA ya kisi sarkari service ka hissa nahi, aur sarkari logo istemal nahi karta." },
  foot_last: { en: "Scheme list last reviewed {date}.", ur: "Schemes ki fehrist akhri baar {date} ko check hui." },
  foot_github: { en: "GitHub", ur: "GitHub" },
  foot_live: { en: "Live app", ur: "Live app" },
  data_error: { en: "Scheme data did not load. If you opened this file from disk, serve the docs folder over http instead.", ur: "Scheme ka data load nahi hua. Agar yeh file disk se khuli hai, to docs folder ko http par chalayein." },
};
// I18N-END

// ===== Pure logic: no DOM, so it can be tested in Node. Mirrors src/schemes.js and src/smsbot.js. =====
// PURE-START
const EDGE = "[\\p{L}\\p{M}\\p{N}]";
function escapeRx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"); }

/** Longest words first, so "mirpur khas" (Sindh) wins over "mirpur" (AJK). Same as src/schemes.js. */
function buildPlaceMatchers(places) {
  return Object.entries(places)
    .flatMap(([province, words]) => words.map((word) => ({ province, word, rx: new RegExp(`(?<!${EDGE})${escapeRx(word)}(?!${EDGE})`, "iu") })))
    .sort((a, b) => b.word.length - a.word.length);
}

/** Returns {province, place} for the first whole-word place name in text, or null. */
function detectProvince(text, matchers) {
  const s = String(text ?? "").replace(/\s+/g, " ");
  for (const m of matchers) if (m.rx.test(s)) return { province: m.province, place: m.word };
  return null;
}

const titleCase = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const rx = (o) => new RegExp(o.source, o.flags);

/** The "HAQ <shehar>" list, worded like regionSms() in src/smsbot.js. */
function regionSms(data, province, place) {
  const pname = data.provinces[province];
  const title = place && place.length <= 3 ? place.toUpperCase() : titleCase(place);
  const label = place && place.toLowerCase() !== pname.toLowerCase() ? `${title} (${pname})` : pname;
  const avail = data.regions[province];
  const lines = data.sms.topics.filter((tp) => avail.includes(tp.id)).map((tp) => {
    const { name, desc } = data.sms.regionLines[tp.id];
    const note = tp.id === "sehat" && province === "punjab" ? data.sms.sehatPunjabNote : "";
    return `${tp.num} ${name} - ${desc}${note}`;
  });
  return [
    `${label} ${data.sms.regionHeader}`,
    ...lines,
    `${data.sms.regionFooter} ${data.lastReviewedLabel} ko check ki gayi.`,
  ].join("\n");
}

/** A scheme's details, split in two texts, worded like schemeSms() in src/smsbot.js. */
function schemeSmsLines(data, id) {
  const s = data.schemes.find((x) => x.id === id);
  return [
    `${s.name_ur}\n${s.what_ur}`,
    `Kaghzaat: ${s.documents.map((d) => d.ur).join(", ")}\nTareeqa: ${s.how_ur}\n${data.sms.detailsFooter}`,
  ];
}

/** Simulator: the bot's routing order (stop, handoff, menu, check, region, scheme number, menu). */
function botReply(raw, data, matchers, liveUrl = "") {
  const { sms } = data;
  const P = sms.patterns;
  const original = String(raw ?? "").trim().slice(0, 500);
  const body = original.replace(rx(P.haq), "").trim();
  const low = body.toLowerCase();
  if (rx(P.stop).test(low)) return [sms.stopReply];
  if (rx(P.handoff).test(low)) return [sms.handoffReply];
  if (!low || rx(P.menu).test(low)) return [sms.menu.join("\n")];
  if (rx(P.check).test(low)) return [liveUrl ? `${data.simNotes.checkLive} ${liveUrl}` : data.simNotes.checkNoLive];
  const region = detectProvince(body, matchers);
  if (region) return [regionSms(data, region.province, region.place)];
  const topic = sms.topics.find((tp) => low === tp.num || new RegExp(tp.pattern).test(low));
  if (topic) return schemeSmsLines(data, topic.id);
  return [sms.menu.join("\n")];
}
// PURE-END

// ===== DOM =====
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Small DOM builder. Text is always set with textContent, never innerHTML. */
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") node.className = v;
    else node.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of [].concat(children)) node.append(c instanceof Node ? c : document.createTextNode(c ?? ""));
  return node;
}

let DATA = null;
let MATCHERS = [];
let uiLang = "en";        // "en" | "ur" (Roman Urdu)
let contentLang = "en";   // language of the scheme cards: "en" | "ur"
let lastQuery = "";

const t = (key, vars = {}) => {
  const entry = T[key];
  let s = entry ? (entry[uiLang] ?? entry.en) : key;
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
};

function applyChrome() {
  document.documentElement.lang = uiLang === "ur" ? "ur-Latn" : "en";
  const date = DATA ? DATA.lastReviewedLabel : "...";
  $$("[data-i18n]").forEach((node) => { node.textContent = t(node.dataset.i18n, { date }); });
  $$("[data-i18n-placeholder]").forEach((node) => { node.setAttribute("placeholder", t(node.dataset.i18nPlaceholder)); });
}

function syncSegmented() {
  $$("[data-content-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.contentLang === contentLang)));
}

function readLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "ur") return saved;
  } catch (_) { /* storage blocked: fall through */ }
  return "en";
}

function setUiLang(lang) {
  uiLang = lang;
  contentLang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch (_) { /* ignore */ }
  applyChrome();
  syncSegmented();
  renderNear(lastQuery);
}

function officialNode(official) {
  if (!official) return el("p", { class: "official" }, t("card_no_link"));
  if (official.url) return el("p", { class: "official" }, [el("a", { href: official.url, rel: "noopener" }, official.label)]);
  return el("p", { class: "official" }, official.label);
}

function schemeCard(s, province) {
  const ur = contentLang === "ur";
  const card = el("article", { class: "scheme", lang: ur ? "ur-Latn" : "en" });
  card.append(el("h4", {}, ur ? s.name_ur : s.name_en));
  if (s.id === "sehat" && province === "punjab") card.append(el("p", {}, [el("span", { class: "tag" }, t("confirm_first"))]));
  card.append(el("p", { class: "scheme-what" }, ur ? s.what_ur : s.what_en));

  const details = el("details");
  details.append(el("summary", {}, t("card_more")));
  const body = el("div");
  body.append(el("h5", {}, t("card_docs")));
  body.append(el("ul", { class: "docs" }, s.documents.map((d) => el("li", {}, ur ? d.ur : d.en))));
  body.append(el("h5", {}, t("card_how")));
  body.append(el("p", { class: "how" }, ur ? s.how_ur : s.how_en));
  body.append(el("h5", {}, t("card_official")));
  body.append(officialNode(s.official));
  details.append(body);
  card.append(details);
  return card;
}

function renderNear(query) {
  lastQuery = query;
  const box = $("#near-results");
  box.replaceChildren();
  if (!DATA) { box.append(el("p", { class: "empty" }, t("data_error"))); return; }
  const q = String(query ?? "").trim();
  if (!q) { box.append(el("p", { class: "empty" }, t("near_empty"))); return; }
  const hit = detectProvince(q, MATCHERS);
  if (!hit) { box.append(el("p", { class: "empty" }, t("near_no_match"))); return; }

  const ids = DATA.regions[hit.province];
  const list = DATA.schemes.filter((s) => ids.includes(s.id));
  box.append(el("div", { class: "result-head" }, [
    el("h3", {}, t("near_showing", { province: DATA.provinces[hit.province] })),
    el("p", {}, t("near_matched", { place: titleCase(hit.place) })),
  ]));
  box.append(el("div", { class: "scheme-cards" }, list.map((s) => schemeCard(s, hit.province))));
  box.append(el("p", { class: "fine" }, t("near_checked", { date: DATA.lastReviewedLabel })));
}

// ----- Simulator -----
function addMsg(kind, text, who) {
  const log = $("#sim-log");
  const node = el("p", { class: `sim-msg ${kind}` });
  if (who) node.append(el("span", { class: "who" }, who));
  node.append(document.createTextNode(text));
  log.append(node);
  log.scrollTop = log.scrollHeight;
}

function sendSim(text) {
  const clean = String(text ?? "").trim();
  if (!clean) return;
  addMsg("me", clean, t("sms_you"));
  if (!DATA) { addMsg("system", t("data_error")); return; }
  for (const reply of botReply(clean, DATA, MATCHERS, LIVE_APP_URL)) addMsg("bot", reply, t("sms_bot"));
  if (/^\s*(HAQ\s*(DOST)?\s*)?(stop|delete|mita ?dein|band)\s*$/i.test(clean)) addMsg("system", t("sim_stop_note"));
}

// ----- Setup -----
function setupLinks() {
  $$("[data-haq-number]").forEach((n) => { n.textContent = HAQ_NUMBER; });
  const ready = /^\+?[\d][\d -]{7,}$/.test(HAQ_NUMBER);
  const smsLink = $("[data-haq-sms]");
  if (ready) smsLink.setAttribute("href", `sms:${HAQ_NUMBER.replace(/[^\d+]/g, "")}?body=HAQ`);
  else smsLink.closest(".cta-sms").hidden = true;

  $$("[data-live-link]").forEach((node) => {
    if (!LIVE_APP_URL) { node.hidden = true; return; }
    const a = node.tagName === "A" ? node : node.querySelector("a");
    a.setAttribute("href", LIVE_APP_URL);
    node.hidden = false;
  });
}

async function loadData() {
  const res = await fetch("data.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(`data.json ${res.status}`);
  return res.json();
}

function wire() {
  $("#lang-toggle").addEventListener("click", () => setUiLang(uiLang === "en" ? "ur" : "en"));

  const form = $("#near-form");
  form.addEventListener("submit", (e) => { e.preventDefault(); renderNear($("#place-input").value); });
  $("#place-input").addEventListener("input", (e) => renderNear(e.target.value));
  $$("[data-content-lang]").forEach((b) => b.addEventListener("click", () => {
    contentLang = b.dataset.contentLang;
    syncSegmented();
    renderNear(lastQuery);
  }));

  const simForm = $("#sim-form");
  simForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#sim-input");
    sendSim(input.value);
    input.value = "";
    input.focus();
  });
  $$("[data-send]").forEach((b) => b.addEventListener("click", () => sendSim(b.dataset.send)));
  $$('a[href="#simulator"]').forEach((a) => a.addEventListener("click", () => {
    setTimeout(() => $("#sim-input").focus({ preventScroll: true }), 450);
  }));
}

async function init() {
  uiLang = readLang();
  contentLang = uiLang;
  setupLinks();
  wire();
  applyChrome();
  syncSegmented();
  try {
    DATA = await loadData();
    MATCHERS = buildPlaceMatchers(DATA.places);
    $("#sim-status").textContent = "";
  } catch (err) {
    $("#sim-status").textContent = t("data_error");
    console.error("Haq Dost: could not load data.json", err);
  }
  applyChrome();
  renderNear(lastQuery);
  if (DATA) addMsg("bot", botReply("MENU", DATA, MATCHERS)[0], t("sms_bot"));
}

init();
