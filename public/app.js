// Haq Dost citizen UI. Vanilla JS, no build step, ~15 KB: loads on a cheap phone over 3G.
const $ = (s) => document.querySelector(s);
const chatEl = $("#chat"), quickEl = $("#quick"), input = $("#input"), sendBtn = $("#send"), micBtn = $("#mic");

const T = {
  roman: {
    tagline: "Sarkari imdad ka aasaan raasta", plan: "Mansooba", planTitle: "Agent ka mansooba", noPlan: 'Shuru karne ke liye "Salam" likhein',
    remindersTitle: "Yaad-dihani", none: "Abhi koi nahi", free: "Bilkul muft.",
    trust1: "Haq Dost kabhi paise ya PIN nahi mangta. CNIC encrypted rakha jata hai aur sirf aap ki ijazat se 8171 par bheja jata hai.",
    mode: "Agent mode", delete: "Mera sara data mita dein", placeholder: "Yahan likhein… ya 🎤 dabayein",
    you: "Aap", agent: "Haq Dost", volunteer: "Volunteer", screening: "Jaanch ka nateeja", checklist: "Kya sath le jana hai",
    where: "Kahan jana hai", approve: "Haan, bhej dein", reject: "Nahi", approvalQ: "Ijazat chahiye",
    approved: "✔ Aap ne ijazat di", rejected: "✖ Aap ne mana kar diya", byCoord: "(coordinator)", waiting: "8171 ke jawab ka intezar…",
    reply: "8171 (BISP) ka sarkari jawab", simulated: "SIMULATED", reminderSet: "Yaad-dihani set", cancel: "Cancel",
    handoff: "Aap ka case ek insani volunteer ko diya gaya hai. Woh jald rabta karenge.", more: "Baqi schemes dikhayein", start: "Salam",
    status: { worth_checking: "Check karein", first_step: "Pehla qadam", enrolled: "Pehle se shamil", unlikely: "Shayad nahi", need_info: "Mazeed maloomat" },
    confirmDelete: "Kya aap waqai apna sara data mita dena chahti/chahte hain?", deleted: "Data mita diya gaya.",
    micNo: "Is browser mein awaz se likhna dastyab nahi.", reminderSent: "Yaad-dihani SMS bhej di gayi", typing: "Haq Dost likh raha hai",
  },
  ur: {
    tagline: "سرکاری امداد کا آسان راستہ", plan: "منصوبہ", planTitle: "ایجنٹ کا منصوبہ", noPlan: "شروع کرنے کے لیے «سلام» لکھیں",
    remindersTitle: "یاد دہانی", none: "ابھی کوئی نہیں", free: "بالکل مفت۔",
    trust1: "حق دوست کبھی پیسے یا پن نہیں مانگتا۔ شناختی کارڈ نمبر خفیہ رکھا جاتا ہے اور صرف آپ کی اجازت سے 8171 پر بھیجا جاتا ہے۔",
    mode: "ایجنٹ موڈ", delete: "میرا سارا ڈیٹا مٹا دیں", placeholder: "یہاں لکھیں… یا 🎤 دبائیں",
    you: "آپ", agent: "حق دوست", volunteer: "رضاکار", screening: "جانچ کا نتیجہ", checklist: "کیا ساتھ لے جانا ہے",
    where: "کہاں جانا ہے", approve: "ہاں، بھیج دیں", reject: "نہیں", approvalQ: "اجازت چاہیے",
    approved: "✔ آپ نے اجازت دی", rejected: "✖ آپ نے منع کر دیا", byCoord: "(کوآرڈینیٹر)", waiting: "8171 کے جواب کا انتظار…",
    reply: "8171 (بی آئی ایس پی) کا سرکاری جواب", simulated: "SIMULATED", reminderSet: "یاد دہانی مقرر", cancel: "منسوخ",
    handoff: "آپ کا کیس ایک رضاکار کو دیا گیا ہے۔ وہ جلد رابطہ کریں گے۔", more: "باقی اسکیمیں دکھائیں", start: "سلام",
    status: { worth_checking: "چیک کریں", first_step: "پہلا قدم", enrolled: "پہلے سے شامل", unlikely: "شاید نہیں", need_info: "مزید معلومات" },
    confirmDelete: "کیا آپ واقعی اپنا سارا ڈیٹا مٹانا چاہتے ہیں؟", deleted: "ڈیٹا مٹا دیا گیا۔",
    micNo: "اس براؤزر میں آواز سے لکھنا دستیاب نہیں۔", reminderSent: "یاد دہانی ایس ایم ایس بھیج دی گئی", typing: "حق دوست لکھ رہا ہے",
  },
  en: {
    tagline: "The easy way to government support", plan: "Plan", planTitle: "Agent's plan", noPlan: 'Type "Hello" to start',
    remindersTitle: "Reminders", none: "None yet", free: "Completely free.",
    trust1: "Haq Dost never asks for money or a PIN. Your CNIC is encrypted and only sent to 8171 with your permission.",
    mode: "Agent mode", delete: "Delete all my data", placeholder: "Type here… or press 🎤",
    you: "You", agent: "Haq Dost", volunteer: "Volunteer", screening: "Screening result", checklist: "What to carry",
    where: "Where to go", approve: "Yes, send it", reject: "No", approvalQ: "Permission needed",
    approved: "✔ You approved", rejected: "✖ You declined", byCoord: "(coordinator)", waiting: "Waiting for 8171's reply…",
    reply: "Official reply from 8171 (BISP)", simulated: "SIMULATED", reminderSet: "Reminder set", cancel: "Cancel",
    handoff: "Your case has been handed to a human volunteer. They will contact you soon.", more: "Show other schemes", start: "Hello",
    status: { worth_checking: "Worth checking", first_step: "First step", enrolled: "Already in", unlikely: "Unlikely", need_info: "Need info" },
    confirmDelete: "Really delete all your data?", deleted: "Your data was deleted.",
    micNo: "Voice typing isn't available in this browser.", reminderSent: "Reminder SMS sent", typing: "Haq Dost is typing",
  },
};
const ICON = { worth_checking: "✓", first_step: "①", enrolled: "★", unlikely: "–", need_info: "?" };
const SCHEME_ICON = { nser: "📋", kafaalat: "💵", taleemi: "🎒", nashonuma: "🍼", sehat: "🏥", bus: "🎓" };

let lang = localStorage.getItem("hd_lang") || "roman";
let lastId = 0, state = null, busy = false, pollTimer = null;
const t = (k) => T[lang][k] ?? T.roman[k] ?? k;

// ---------------- language ----------------
function applyLang() {
  document.documentElement.lang = lang === "ur" ? "ur" : lang === "en" ? "en" : "ur-Latn";
  document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); el.dir = lang === "ur" ? "rtl" : "auto"; });
  input.placeholder = t("placeholder");
  input.dir = lang === "ur" ? "rtl" : "auto";
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
}
document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
  lang = b.dataset.lang; localStorage.setItem("hd_lang", lang); applyLang();
  fetch("/api/lang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang }) });
  chatEl.innerHTML = ""; lastId = 0; refresh(true);
}));

// ---------------- API ----------------
async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

async function refresh(full = false) {
  try {
    const s = await api(`/api/state?after=${full ? 0 : lastId}`);
    apply(s, full);
  } catch (e) {
    if (String(e.message).includes("no session")) apply(await api("/api/session", {}), true);
  }
}

function apply(s, full) {
  state = s;
  if (full) { chatEl.innerHTML = ""; lastId = 0; }
  for (const m of s.chat) if (m.id > lastId) { renderEntry(m); lastId = m.id; }
  updateApprovals();
  renderPlan(s.plan);
  renderReminders(s.reminders);
  renderQuick();
  $("#mode").textContent = s.mode === "claude" ? "Claude AI" : "Guided";
  $("#smsMode").textContent = s.sms.connected ? "Android gateway" : "mock (no phone)";
  if (!s.chat.length && full && !chatEl.children.length) greet();
}

function greet() {
  const div = el("div", "msg agent");
  div.innerHTML = `<span class="who">${t("agent")}</span>`;
  div.append(lang === "en"
    ? "Assalam-o-Alaikum! I'm Haq Dost. I help your family find which government support to check and what documents to take. Tap “Hello” or just tell me about your household."
    : lang === "ur" ? "السلام علیکم! میں حق دوست ہوں۔ میں آپ کے گھر کے لیے سرکاری امداد اور ضروری کاغذات ڈھونڈنے میں مدد کرتا ہوں۔ «سلام» دبائیں۔"
    : "Assalam-o-Alaikum! Main Haq Dost hoon. Main aap ke ghar ke liye sarkari imdad aur zaroori kaghzaat dhoondne mein madad karta hoon. “Salam” dabayein ya apne ghar ke baare mein batayein.");
  chatEl.append(div);
  setQuick([{ label: t("start"), value: t("start") }]);
}

// ---------------- rendering ----------------
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function isUrduScript(s) { return /[؀-ۿ]/.test(s || ""); }

function renderEntry(m) {
  const meta = m.meta || {};
  let node;
  if (m.sender === "user") {
    node = el("div", "msg user"); node.append(el("span", "who", t("you")), document.createTextNode(m.text));
  } else if (meta.kind === "screening") node = screeningCard(meta);
  else if (meta.kind === "checklist") node = checklistCard(meta);
  else if (meta.kind === "approval") node = approvalCard(meta);
  else if (meta.kind === "reminder") node = reminderCard(meta);
  else if (meta.kind === "bisp_reply") node = replyCard(meta);
  else if (meta.kind === "handoff") { node = el("div", "card"); node.append(el("h3", null, "🙋 " + t("volunteer")), el("p", null, t("handoff"))); }
  else if (meta.kind === "decision") node = el("div", "event", meta.approved ? `${t("approved")} #${meta.actionId} ${meta.by === "coordinator" ? t("byCoord") : ""}` : `${t("rejected")} #${meta.actionId}`);
  else if (meta.kind === "reminder_sent") node = el("div", "event", `📩 ${t("reminderSent")}: ${meta.text}`);
  else if (m.text) {
    node = el("div", "msg " + (m.sender === "volunteer" ? "volunteer" : "agent"));
    node.append(el("span", "who", m.sender === "volunteer" ? t("volunteer") : t("agent")));
    const span = el("span", null, m.text); if (isUrduScript(m.text)) span.dir = "rtl";
    node.append(span, speakBtn(m.text));
  }
  if (node) { node.dataset.id = m.id; chatEl.append(node); chatEl.scrollTop = chatEl.scrollHeight; }
}

function screeningCard(meta) {
  const c = el("div", "card");
  c.append(el("h3", null, "🔎 " + t("screening")));
  const order = { worth_checking: 0, first_step: 1, enrolled: 2, need_info: 3, unlikely: 4 };
  const rs = [...meta.results].sort((a, b) => order[a.status] - order[b.status]);
  let hidden = 0;
  for (const r of rs) {
    const row = el("div", `scheme st-${r.status}`);
    const ic = el("div", "ic", SCHEME_ICON[r.id] || ICON[r.status]); ic.setAttribute("aria-hidden", "true");
    const body = el("div");
    const title = el("div"); title.append(el("b", null, lang === "en" ? r.name_en : r.name_ur), el("span", "chip", t("status")[r.status]));
    body.append(title, el("p", "why", r.reasons.join(" ")));
    if (["worth_checking", "first_step"].includes(r.status)) body.append(el("div", "how", "➜ " + (lang === "en" ? r.how_en : r.how_ur)));
    row.append(ic, body);
    if (r.status === "unlikely") { row.classList.add("collapsed"); hidden++; }
    c.append(row);
  }
  if (hidden) {
    const b = el("button", "more", `${t("more")} (${hidden})`);
    b.onclick = () => { c.querySelectorAll(".collapsed").forEach((x) => x.classList.remove("collapsed")); b.remove(); };
    c.append(b);
  }
  return c;
}

function checklistCard(meta) {
  const c = el("div", "card");
  c.append(el("h3", null, "📎 " + t("checklist")));
  const ul = el("ul", "docs");
  (lang === "en" ? meta.documents : meta.documents_ur || meta.documents).forEach((d) => {
    const li = el("li"), lab = el("label"), cb = el("input"); cb.type = "checkbox";
    const key = "hd_doc_" + d; cb.checked = localStorage.getItem(key) === "1";
    cb.onchange = () => localStorage.setItem(key, cb.checked ? "1" : "0");
    lab.append(cb, document.createTextNode(d)); li.append(lab); ul.append(li);
  });
  c.append(ul, el("h3", null, "📍 " + t("where")));
  for (const s of meta.steps) {
    const p = el("p", "where"); p.append(el("b", null, (lang === "en" ? s.name_en : s.name_ur) + ": "), document.createTextNode(lang === "en" ? s.how_en : s.how_ur));
    if (s.official?.url) { const a = el("a", null, " ↗"); a.href = s.official.url; a.target = "_blank"; a.rel = "noopener"; a.setAttribute("aria-label", "official website"); p.append(a); }
    c.append(p);
  }
  if (meta.safety) c.append(el("div", "warn", "⚠ " + meta.safety));
  return c;
}

function approvalCard(meta) {
  const c = el("div", "card approval");
  c.dataset.action = meta.actionId;
  c.append(el("h3", null, "🔐 " + t("approvalQ") + ` #${meta.actionId}`), el("p", "q", meta.summary));
  if (meta.why) c.append(el("p", "why", meta.why));
  const row = el("div", "btnrow");
  const yes = el("button", "big yes", t("approve")), no = el("button", "big no", t("reject"));
  yes.onclick = () => decideAction(meta.actionId, true, row);
  no.onclick = () => decideAction(meta.actionId, false, row);
  row.append(yes, no); c.append(row);
  return c;
}

function updateApprovals() {
  if (!state) return;
  for (const card of chatEl.querySelectorAll(".approval")) {
    const a = state.actions.find((x) => x.id === Number(card.dataset.action));
    if (!a || a.status === "pending") continue;
    const row = card.querySelector(".btnrow");
    if (row && !row.dataset.final) {
      row.dataset.final = a.status;
      row.innerHTML = "";
      const ok = !["rejected", "failed"].includes(a.status);
      row.append(el("span", "decided " + (ok ? "ok" : "bad"), a.status === "rejected" ? t("rejected") : a.status === "failed" ? "✖ failed" : t("approved")));
    }
    if (a.status === "waiting_reply" && !card.querySelector(".wait")) {
      const w = el("p", "small wait", "⏳ " + t("waiting")); if (a.result?.simulated) w.append(el("span", "badge", t("simulated"))); card.append(w);
    }
    if (a.status !== "waiting_reply") card.querySelector(".wait")?.remove();
  }
}

function replyCard(meta) {
  const c = el("div", "card reply");
  c.append(el("h3", null, "📨 " + t("reply")));
  const q = el("blockquote", null, meta.reply); if (isUrduScript(meta.reply)) q.dir = "rtl";
  c.append(q, speakBtn(meta.reply));
  return c;
}

function reminderCard(meta) {
  const c = el("div", "card");
  const when = new Date(meta.dueAt).toLocaleString(lang === "en" ? "en-PK" : "ur-PK", { timeZone: "Asia/Karachi", weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  c.append(el("h3", null, "⏰ " + t("reminderSet")), el("p", null, meta.text), el("p", "small", `${when} → ${meta.to}`));
  return c;
}

function speakBtn(text) {
  const b = el("button", "speak", "🔊");
  b.type = "button"; b.setAttribute("aria-label", "Parh kar sunayein (read aloud)");
  b.onclick = () => speak(text);
  return b;
}

function renderPlan(plan) {
  const steps = $("#steps");
  if (!plan) return;
  $("#goal").textContent = plan.goal || "";
  steps.innerHTML = "";
  for (const s of plan.steps) {
    const li = el("li", s.status);
    li.append(el("span", "ic", s.status === "done" ? "✓" : s.status === "doing" ? "…" : s.status === "blocked" ? "!" : "·"), el("span", null, s.text));
    steps.append(li);
  }
}

function renderReminders(list) {
  const ul = $("#reminders"); ul.innerHTML = "";
  const live = list.filter((r) => r.status !== "cancelled");
  if (!live.length) { ul.append(el("li", "small", t("none"))); return; }
  for (const r of live) {
    const li = el("li", null, `${r.text.slice(0, 60)} — ${new Date(r.dueAt).toLocaleDateString("en-PK", { timeZone: "Asia/Karachi" })} (${r.status})`);
    if (r.status === "scheduled") {
      const b = el("button", "linkbtn", " " + t("cancel"));
      b.onclick = async () => { await api(`/api/reminders/${r.id}/cancel`, {}); refresh(); };
      li.append(b);
    }
    ul.append(li);
  }
}

function renderQuick() {
  // Buttons come from the newest agent question, unless the user already answered after it.
  const all = (window.__allChat = (window.__allChat || []).concat(state.chat).filter((v, i, a) => a.findIndex((x) => x.id === v.id) === i));
  const lastQ = [...all].reverse().find((c) => c.sender === "agent" && c.meta?.kind === "question");
  const lastUser = [...all].reverse().find((c) => c.sender === "user");
  const pendingApproval = state.actions.some((a) => a.status === "pending");
  if (lastQ && (!lastUser || lastUser.id < lastQ.id) && lastQ.meta.options?.length && !pendingApproval) setQuick(lastQ.meta.options);
  else if (all.length) setQuick([]);
}

function setQuick(options) {
  quickEl.innerHTML = "";
  for (const o of options) {
    const b = el("button", null, o.label); b.type = "button";
    b.onclick = () => send(o.value, o.label);
    quickEl.append(b);
  }
}

// ---------------- actions ----------------
async function send(text, shownAs) {
  if (busy || !text.trim()) return;
  busy = true; sendBtn.disabled = true; setQuick([]);
  const echo = el("div", "msg user"); echo.append(el("span", "who", t("you")), document.createTextNode(shownAs || text)); echo.dataset.pending = "1";
  chatEl.append(echo);
  const typing = el("div", "typing"); typing.innerHTML = `${t("typing")} <span>●</span><span>●</span><span>●</span>`;
  chatEl.append(typing); chatEl.scrollTop = chatEl.scrollHeight;
  try {
    const s = await api("/api/message", { text, after: lastId });
    echo.remove(); typing.remove();
    apply(s, false);
  } catch (e) {
    typing.remove();
    echo.after(el("div", "event", "⚠ " + e.message));
  } finally { busy = false; sendBtn.disabled = false; input.focus(); }
}

async function decideAction(id, approve, row) {
  row.querySelectorAll("button").forEach((b) => (b.disabled = true));
  try { apply(await api(`/api/actions/${id}/decision`, { approve, after: lastId }), false); }
  catch (e) { row.append(el("span", "small", "⚠ " + e.message)); row.querySelectorAll("button").forEach((b) => (b.disabled = false)); }
  setTimeout(refresh, 1500);
}

$("#composer").addEventListener("submit", (e) => { e.preventDefault(); const v = input.value; input.value = ""; autosize(); send(v); });
input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); $("#composer").requestSubmit(); } });
function autosize() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 140) + "px"; }
input.addEventListener("input", autosize);

$("#deleteMe").addEventListener("click", async () => {
  if (!confirm(t("confirmDelete"))) return;
  await api("/api/me/delete", {});
  localStorage.clear(); chatEl.innerHTML = ""; lastId = 0; window.__allChat = [];
  alert(t("deleted")); location.reload();
});
$("#planToggle").addEventListener("click", (e) => {
  const side = $("#side"); side.classList.toggle("open");
  e.currentTarget.setAttribute("aria-expanded", String(side.classList.contains("open")));
});

// ---------------- voice ----------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
micBtn.addEventListener("click", () => {
  if (!SR) { alert(t("micNo")); return; }
  if (rec) { rec.stop(); return; }
  rec = new SR();
  rec.lang = lang === "en" ? "en-PK" : "ur-PK";
  rec.interimResults = true;
  rec.onresult = (e) => { input.value = [...e.results].map((r) => r[0].transcript).join(" "); autosize(); };
  rec.onend = () => { micBtn.classList.remove("rec"); rec = null; if (input.value.trim()) $("#composer").requestSubmit(); };
  rec.onerror = () => { micBtn.classList.remove("rec"); rec = null; };
  micBtn.classList.add("rec"); rec.start();
});

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const want = isUrduScript(text) ? ["ur-PK", "ur"] : lang === "en" ? ["en-PK", "en-IN", "en"] : ["ur-PK", "hi-IN", "en-IN"];
  u.voice = want.map((w) => voices.find((v) => v.lang?.toLowerCase().startsWith(w.toLowerCase()))).find(Boolean) || null;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

// ---------------- boot ----------------
applyLang();
(async () => {
  try { apply(await api("/api/state?after=0"), true); }
  catch { apply(await api("/api/session", {}), true); }
  pollTimer = setInterval(() => { if (!busy && !document.hidden) refresh(); }, 3000);
})();
