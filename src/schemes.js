// Scheme catalog + deterministic screening rules.
//
// Design rule: Haq Dost never promises money and never states a cash amount as fact.
// Public figures for these programmes conflict across sources (checked 2026-12-05), and the
// BISP PMT formula is not public. So the engine only says whether a scheme is WORTH CHECKING,
// gives the reason, and sends the user to the official channel that decides.

export const LAST_REVIEWED = "2026-12-05";

export const PROFILE_FIELDS = {
  province: { type: "enum", values: ["punjab", "sindh", "kp", "balochistan", "islamabad", "ajk", "gb"], q_ur: "Aap kis soobay (province) mein rehte hain?", q_en: "Which province do you live in?" },
  applicant_gender: { type: "enum", values: ["female", "male"], q_ur: "Kya aap khatoon hain ya mard?", q_en: "Are you a woman or a man?" },
  marital_status: { type: "enum", values: ["married", "widowed", "divorced", "single"], q_ur: "Aap shadi shuda, bewah, talaq yafta ya ghair shadi shuda hain?", q_en: "Are you married, widowed, divorced or single?" },
  has_cnic: { type: "bool", q_ur: "Kya aap (ya ghar ki khatoon) ke paas CNIC hai?", q_en: "Do you (or the woman of the house) have a CNIC?" },
  household_size: { type: "int", min: 1, max: 30, q_ur: "Ghar mein kul kitne afrad rehte hain?", q_en: "How many people live in your household?" },
  monthly_income: { type: "int", min: 0, max: 5000000, q_ur: "Poore ghar ki mahana aamdani taqreeban kitni hai (rupay)?", q_en: "Roughly what is the whole household's monthly income (rupees)?" },
  govt_employee_in_house: { type: "bool", q_ur: "Kya ghar mein koi sarkari mulazim hai?", q_en: "Does anyone in the household have a government job?" },
  owns_car: { type: "bool", q_ur: "Kya ghar mein kisi ke naam gaari (car) hai?", q_en: "Does anyone in the household own a car?" },
  in_nser_survey: { type: "enum", values: ["yes", "no", "unknown"], q_ur: "Kya aap ka ghar BISP ke survey (NSER) mein register hai?", q_en: "Is your household registered in the BISP survey (NSER)?" },
  receives_kafaalat: { type: "enum", values: ["yes", "no", "unknown"], q_ur: "Kya aap ko pehle se BISP Kafaalat ki qist milti hai?", q_en: "Do you already receive the BISP Kafaalat payment?" },
  children_school_age: { type: "int", min: 0, max: 20, q_ur: "Ghar mein 4 se 22 saal ke kitne bachay hain?", q_en: "How many children aged 4 to 22 are in the household?" },
  pregnant_or_child_under2: { type: "bool", q_ur: "Kya ghar mein koi khatoon hamla hai ya 2 saal se chhota bacha hai?", q_en: "Is anyone pregnant, or is there a child under 2?" },
  disability_in_house: { type: "bool", q_ur: "Kya ghar mein koi maazoor (disabled) fard hai?", q_en: "Does anyone in the household have a disability?" },
  undergrad_public_university: { type: "bool", q_ur: "Kya ghar ka koi fard sarkari university mein BS/undergraduate parh raha hai ya admission le raha hai?", q_en: "Is anyone studying (or admitted) for an undergraduate degree at a public university?" },
};

// Ask in this order; the engine says which ones it still needs.
export const QUESTION_ORDER = [
  "province", "applicant_gender", "household_size", "monthly_income", "has_cnic", "in_nser_survey",
  "receives_kafaalat", "govt_employee_in_house", "owns_car", "children_school_age",
  "pregnant_or_child_under2", "disability_in_house", "undergrad_public_university",
];

// Shared documents, so the checklist de-duplicates across schemes. Roman Urdu + English.
export const DOCS = {
  cnic_adults: { ur: "Ghar ke har baalig fard ka CNIC", en: "CNIC of every adult in the household" },
  cnic_woman: { ur: "Ghar ki khatoon (darkhwast guzar) ka apna CNIC", en: "The woman applicant's own valid CNIC" },
  bform: { ur: "Har bachay ka B-Form (NADRA)", en: "B-Form (NADRA child registration) for each child" },
  bill: { ur: "Bijli/gas ka haaliya bill (agar ho)", en: "Recent electricity/gas bill, if available" },
  school_proof: { ur: "School dakhla ka saboot", en: "School admission/enrolment proof" },
  health_card: { ur: "Hospital ka hamal/sehat card", en: "Pregnancy/health card from the facility" },
  income_proof: { ur: "Aamdani ka saboot (salary slip / income certificate)", en: "Income proof (salary slip / income certificate)" },
  admission_letter: { ur: "University ka admission letter", en: "University admission letter" },
  student_id: { ur: "Talib-e-ilm ka CNIC/B-Form", en: "Student's CNIC/B-Form" },
};

export const SCHEMES = {
  nser: {
    name_en: "BISP household survey (NSER) registration / update",
    name_ur: "BISP survey (NSER) mein registration",
    what_en: "The national socio-economic registry. Almost every BISP programme decides eligibility from this survey, so it is the first door.",
    what_ur: "Taqreeban har BISP programme isi survey se faisla karta hai ke aap mustahiq hain ya nahi. Yeh pehla darwaza hai.",
    documents: ["cnic_adults", "bform", "bill"],
    how_en: "Visit your nearest BISP Tehsil office or registration desk. Registration is free.",
    how_ur: "Apne qareebi BISP Tehsil daftar ya registration desk par jayein. Registration bilkul muft hai.",
    official: { channel: "office", label: "BISP Tehsil office / 8171 web portal", url: "https://8171.bisp.gov.pk" },
  },
  kafaalat: {
    name_en: "Benazir Kafaalat (quarterly cash support)",
    name_ur: "Benazir Kafaalat (har teen mahine naqad imdad)",
    what_en: "Quarterly cash for the woman of a low-income household, decided by the household's NSER poverty score (PMT).",
    what_ur: "Kam aamdani wale ghar ki khatoon ko har teen mahine naqad raqam. Faisla NSER survey ke score (PMT) se hota hai.",
    documents: ["cnic_woman"],
    how_en: "Send the woman's 13-digit CNIC number by SMS to 8171 (free), or check on the 8171 web portal.",
    how_ur: "Khatoon ka 13 hindson wala CNIC number SMS karke 8171 par bhejein (muft), ya 8171 web portal par check karein.",
    official: { channel: "sms", label: "SMS CNIC to 8171", shortcode: "8171", url: "https://8171.bisp.gov.pk" },
  },
  taleemi: {
    name_en: "Benazir Taleemi Wazaif (school stipend)",
    name_ur: "Benazir Taleemi Wazaif (school wazifa)",
    what_en: "Quarterly stipend for school-going children (about 4–22 years) of Kafaalat families. Reported to need regular attendance (about 70%).",
    what_ur: "Kafaalat wale gharon ke school jane wale bachon (taqreeban 4 se 22 saal) ke liye har teen mahine wazifa. Hazri (taqreeban 70%) zaroori batayi jati hai.",
    documents: ["cnic_woman", "bform", "school_proof"],
    how_en: "Get the child admitted to school, then enrol at the BISP Taleemi Wazaif desk / Tehsil office with the documents.",
    how_ur: "Bachay ko school mein dakhil karwayein, phir in kaghzaat ke sath BISP Taleemi Wazaif desk / Tehsil daftar par enrol karwayein.",
    official: { channel: "office", label: "BISP Tehsil office", url: "https://8171.bisp.gov.pk" },
  },
  nashonuma: {
    name_en: "Benazir Nashonuma (mother & child nutrition)",
    name_ur: "Benazir Nashonuma (maa aur bachay ki ghiza)",
    what_en: "Support for pregnant/breastfeeding women and children under 2 in Kafaalat families, linked to health-facility visits and nutrition sachets.",
    what_ur: "Kafaalat gharon ki hamla/doodh pilane wali khawateen aur 2 saal se chhote bachon ke liye imdad, sehat markaz ke visits se mashroot.",
    documents: ["cnic_woman", "bform", "health_card"],
    how_en: "Visit the Nashonuma facilitation centre at a government health facility.",
    how_ur: "Kisi sarkari hospital/sehat markaz mein Nashonuma facilitation centre par jayein.",
    official: { channel: "office", label: "Nashonuma centre at a govt health facility", url: "https://8171.bisp.gov.pk" },
  },
  sehat: {
    name_en: "Sehat Card (free hospital treatment)",
    name_ur: "Sehat Card (muft hospital ilaj)",
    what_en: "Government health insurance for hospital treatment. Coverage is decided by province and by the permanent address on the CNIC, and it has changed recently.",
    what_ur: "Hospital ilaj ke liye sarkari sehat insurance. Yeh soobay aur CNIC par likhe mustaqil pate se tay hota hai, aur haal hi mein badla hai.",
    documents: ["cnic_adults", "bform"],
    how_en: "Check with your province's health card programme before going to hospital.",
    how_ur: "Hospital jane se pehle apne soobay ke Sehat Card programme se tasdeeq karein.",
    official: { channel: "helpline", label: "Provincial Sehat Card programme" },
  },
  bus: {
    name_en: "Benazir Undergraduate Scholarship (HEC)",
    name_ur: "Benazir Undergraduate Scholarship (HEC)",
    what_en: "Tuition plus a monthly stipend for need-based undergraduates at public-sector universities. Official PASS listing: family income up to Rs 45,000/month.",
    what_ur: "Sarkari universities ke mustahiq undergraduate talba ke liye fees aur mahana wazifa. Sarkari (PASS) listing: ghar ki aamdani Rs 45,000 mahana tak.",
    documents: ["student_id", "cnic_adults", "income_proof", "admission_letter"],
    how_en: "Apply through HEC's scholarship portal when the cycle opens; your university's financial-aid office announces it.",
    how_ur: "Jab HEC portal khule to apply karein; university ka financial-aid office iska elaan karta hai.",
    official: { channel: "portal", label: "HEC scholarship portal / university financial-aid office", url: "https://www.pass.gov.pk" },
  },
};

export const SAFETY_NOTE_UR = "Yaad rakhein: BISP kabhi paise nahi mangta. Sarkari SMS sirf 8171 se aata hai. Kisi agent ko paise ya PIN na dein.";
export const SAFETY_NOTE_EN = "Remember: BISP never asks for money. Official SMS only comes from 8171. Never give money or a PIN to an 'agent'.";

const yes = (v) => v === true || v === "yes";
const known = (v) => v !== undefined && v !== null && v !== "" && v !== "unknown";

/**
 * Screen a profile against every scheme.
 * status: enrolled | worth_checking | first_step | unlikely | need_info
 */
export function screen(profile = {}) {
  const p = profile;
  const out = [];
  const add = (id, status, reasons, missing = []) => out.push({ id, status, reasons, missing, ...pick(SCHEMES[id]) });

  // --- NSER survey: the prerequisite ---
  if (p.in_nser_survey === "yes") add("nser", "enrolled", ["Household says it is already in the NSER survey. Update it if income, family size or address changed."]);
  else add("nser", "first_step", [p.in_nser_survey === "no"
    ? "Household is not in the NSER survey, so BISP cannot assess it yet."
    : "Not sure if the household is in the survey; checking 8171 or visiting the Tehsil office will tell."]);

  // --- Kafaalat ---
  {
    const missing = ["household_size", "monthly_income", "has_cnic"].filter((k) => !known(p[k]));
    const reasons = [];
    if (yes(p.receives_kafaalat)) add("kafaalat", "enrolled", ["Already receiving Kafaalat."]);
    else if (yes(p.govt_employee_in_house) || yes(p.owns_car)) {
      reasons.push("Government employment or car ownership in the household is reported as a BISP exclusion signal.");
      reasons.push("If this is wrong or has changed, the survey can be updated at the Tehsil office.");
      add("kafaalat", "unlikely", reasons);
    } else if (missing.length) add("kafaalat", "need_info", ["Need a few more answers."], missing);
    else {
      const perHead = Number(p.monthly_income) / Math.max(1, Number(p.household_size));
      if (p.has_cnic === false) reasons.push("The woman applicant needs her own valid CNIC first (NADRA).");
      if (p.applicant_gender === "male") reasons.push("Kafaalat is paid to the woman of the household, so she should be the one to check and register.");
      if (yes(p.disability_in_house)) reasons.push("A household member with a disability is reported to qualify under a relaxed cutoff; get a NADRA disability CNIC if not done.");
      if (perHead <= 12000) {
        reasons.unshift(`About Rs ${Math.round(perHead).toLocaleString("en-PK")} per person per month — low enough that checking 8171 is worth it (Haq Dost's rough guide, not BISP's formula).`);
        add("kafaalat", "worth_checking", reasons);
      } else {
        reasons.unshift(`About Rs ${Math.round(perHead).toLocaleString("en-PK")} per person per month — probably above the poverty-score cutoff by Haq Dost's rough guide, but only 8171 can say for sure — checking is still free.`);
        add("kafaalat", "unlikely", reasons);
      }
    }
  }
  const kaf = out.find((s) => s.id === "kafaalat");
  const kafOk = ["enrolled", "worth_checking"].includes(kaf.status);

  // --- Taleemi Wazaif ---
  if (!known(p.children_school_age)) add("taleemi", "need_info", ["Need number of children aged 4–22."], ["children_school_age"]);
  else if (Number(p.children_school_age) === 0) add("taleemi", "unlikely", ["No children aged 4–22 in the household."]);
  else if (kaf.status === "enrolled") add("taleemi", "worth_checking", [`${p.children_school_age} child(ren) aged 4–22 in a Kafaalat household. Out-of-school children must be admitted to school first.`]);
  else if (kafOk) add("taleemi", "worth_checking", ["Depends on Kafaalat: if 8171 confirms Kafaalat, enrol the children for the stipend."]);
  else add("taleemi", "unlikely", ["Only for Kafaalat households."]);

  // --- Nashonuma ---
  if (!known(p.pregnant_or_child_under2)) add("nashonuma", "need_info", ["Need to know about pregnancy / child under 2."], ["pregnant_or_child_under2"]);
  else if (!yes(p.pregnant_or_child_under2)) add("nashonuma", "unlikely", ["No pregnancy or child under 2 right now."]);
  else if (kafOk) add("nashonuma", "worth_checking", ["Pregnancy or child under 2 in a (possible) Kafaalat household. Go early: it covers pregnancy up to the child's 2nd birthday."]);
  else add("nashonuma", "unlikely", ["Only for Kafaalat households."]);

  // --- Sehat Card ---
  {
    const prov = p.province;
    if (!known(prov)) add("sehat", "need_info", ["Need the province."], ["province"]);
    else if (prov === "islamabad") add("sehat", "worth_checking", ["Islamabad's federal health card was relaunched in Jan 2026 for families whose CNIC permanent address is Islamabad (reported)."]);
    else if (prov === "ajk" || prov === "gb") add("sehat", "worth_checking", ["AJK/GB have been covered by the federal Sehat Sahulat programme; confirm current status with the programme."]);
    else if (prov === "kp") add("sehat", "worth_checking", ["KP runs its own Sehat Card Plus for KP-domiciled families registered with NADRA."]);
    else if (prov === "punjab") add("sehat", "worth_checking", ["Punjab's health card rules changed in 2025 (reports differ on public vs private hospital cover). Confirm with the Punjab programme before admission."]);
    else add("sehat", "unlikely", ["We found no universal Sehat Card for this province; ask the district health office about local schemes."]);
  }

  // --- Benazir Undergraduate Scholarship ---
  if (!known(p.undergrad_public_university)) add("bus", "need_info", ["Need to know about university students."], ["undergrad_public_university"]);
  else if (!yes(p.undergrad_public_university)) add("bus", "unlikely", ["No undergraduate at a public university in the household."]);
  else if (!known(p.monthly_income)) add("bus", "need_info", ["Need household income."], ["monthly_income"]);
  else if (Number(p.monthly_income) <= 45000) add("bus", "worth_checking", [`Household income Rs ${Number(p.monthly_income).toLocaleString("en-PK")} is within the Rs 45,000/month limit on the official listing.`]);
  else add("bus", "unlikely", ["Household income is above the Rs 45,000/month limit on the official listing."]);

  return out;
}

function pick(s) {
  return { name_en: s.name_en, name_ur: s.name_ur, what_en: s.what_en, what_ur: s.what_ur, documents: s.documents, how_en: s.how_en, how_ur: s.how_ur, official: s.official };
}

/** Which profile fields are still unknown, in the order we should ask. */
export function nextQuestions(profile = {}) {
  // "unknown" is a valid answer ("pata nahi"), so only truly unanswered fields are asked.
  return QUESTION_ORDER.filter((k) => profile[k] === undefined || profile[k] === null || profile[k] === "");
}

/** Validate + coerce one profile field. Returns {ok, value} or {ok:false, error}. */
export function coerceField(key, raw) {
  const f = PROFILE_FIELDS[key];
  if (!f) return { ok: false, error: `unknown field ${key}` };
  if (f.type === "bool") {
    if (typeof raw === "boolean") return { ok: true, value: raw };
    const s = String(raw).toLowerCase().trim();
    if (["yes", "true", "haan", "han", "ji", "jee", "ha", "y", "1"].includes(s)) return { ok: true, value: true };
    if (["no", "false", "nahi", "nahin", "na", "n", "0"].includes(s)) return { ok: true, value: false };
    return { ok: false, error: "expected yes/no" };
  }
  if (f.type === "int") {
    const n = Number(String(raw).replace(/[,\s]/g, "").replace(/rs\.?/i, ""));
    if (!Number.isFinite(n) || n < f.min || n > f.max) return { ok: false, error: `expected a number ${f.min}-${f.max}` };
    return { ok: true, value: Math.round(n) };
  }
  if (f.type === "enum") {
    const s = String(raw).toLowerCase().trim();
    if (f.values.includes(s)) return { ok: true, value: s };
    return { ok: false, error: `expected one of ${f.values.join(", ")}` };
  }
  return { ok: false, error: "bad type" };
}

/** Documents checklist across every scheme worth acting on, de-duplicated. */
export function buildChecklist(results) {
  const act = results.filter((r) => ["worth_checking", "first_step"].includes(r.status));
  const keys = [...new Set(act.flatMap((r) => r.documents))];
  const docs = keys.map((k) => DOCS[k].en);
  const docs_ur = keys.map((k) => DOCS[k].ur);
  const steps = act.map((r) => ({ scheme: r.id, name_ur: r.name_ur, name_en: r.name_en, how_ur: r.how_ur, how_en: r.how_en, official: r.official }));
  return { documents: docs, documents_ur: docs_ur, steps };
}

// ---------- regions: "HAQ <shehar>" gives the schemes for that province ----------
export const PROVINCE_NAME = { punjab: "Punjab", sindh: "Sindh", kp: "KP", balochistan: "Balochistan", islamabad: "Islamabad", ajk: "AJK", gb: "GB" };

// Lowercase words that map to a province. Roman Urdu/English plus Urdu script.
export const PLACES = {
  punjab: [
    "punjab", "panjab", "پنجاب", "lahore", "لاہور", "rawalpindi", "pindi", "راولپنڈی", "پنڈی",
    "faisalabad", "فیصل آباد", "multan", "ملتان", "gujranwala", "گوجرانوالہ", "sialkot", "سیالکوٹ",
    "bahawalpur", "بہاولپور", "sargodha", "سرگودھا", "sahiwal", "ساہیوال", "dg khan", "d.g. khan",
    "dera ghazi khan", "ڈیرہ غازی خان", "rahim yar khan", "رحیم یار خان", "sheikhupura", "شیخوپورہ",
    "jhang", "جھنگ", "okara", "اوکاڑہ", "kasur", "قصور", "gujrat", "گجرات", "mianwali", "attock", "khanewal",
  ],
  sindh: [
    "sindh", "sind", "سندھ", "karachi", "کراچی", "hyderabad", "حیدرآباد", "sukkur", "سکھر",
    "larkana", "لاڑکانہ", "nawabshah", "nawab shah", "نواب شاہ", "mirpurkhas", "mirpur khas", "میرپور خاص",
    "thatta", "ٹھٹہ", "badin", "بدین", "thar", "tharparkar", "تھر", "dadu", "jacobabad", "khairpur", "shikarpur",
  ],
  kp: [
    "kp", "kpk", "khyber pakhtunkhwa", "khyber pakhtun khwa", "khyber", "pakhtunkhwa", "خیبر پختونخوا",
    "peshawar", "پشاور", "mardan", "مردان", "swat", "سوات", "nowshera", "نوشہرہ", "abbottabad", "ایبٹ آباد",
    "kohat", "کوہاٹ", "bannu", "بنوں", "dera ismail khan", "ڈیرہ اسماعیل خان", "d.i. khan", "di khan",
    "charsadda", "چارسدہ", "swabi", "صوابی", "mansehra", "منسہرہ",
  ],
  balochistan: [
    "balochistan", "baluchistan", "بلوچستان", "quetta", "کوئٹہ", "gwadar", "گوادر", "turbat", "تربت",
    "khuzdar", "خضدار", "sibi", "سبی", "zhob", "ژوب", "chaman", "چمن",
  ],
  islamabad: ["islamabad", "اسلام آباد", "ict"],
  ajk: [
    "ajk", "azad kashmir", "azad jammu kashmir", "آزاد کشمیر", "muzaffarabad", "مظفرآباد",
    "mirpur", "میرپور", "kotli", "کوٹلی", "rawalakot", "راولاکوٹ",
  ],
  gb: ["gb", "gilgit", "گلگت", "gilgit baltistan", "gilgit-baltistan", "گلگت بلتستان", "baltistan", "skardu", "اسکردو", "hunza", "ہنزہ"],
};

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
// Word boundary that also works for Urdu script (JS \b only knows ASCII letters).
const EDGE = "[\\p{L}\\p{M}\\p{N}]";
// Longest words first, so "mirpur khas" (Sindh) wins over "mirpur" (AJK).
const PLACE_MATCHERS = Object.entries(PLACES)
  .flatMap(([province, words]) => words.map((word) => ({ province, word, rx: new RegExp(`(?<!${EDGE})${escapeRx(word)}(?!${EDGE})`, "iu") })))
  .sort((a, b) => b.word.length - a.word.length);

/** Find the province named in a text. Returns {province, place} or null. */
export function detectProvince(text) {
  const s = String(text ?? "").replace(/\s+/g, " ");
  for (const m of PLACE_MATCHERS) if (m.rx.test(s)) return { province: m.province, place: m.word };
  return null;
}

// nser, kafaalat, taleemi, nashonuma and bus are national. Sehat Card applies only to these five (not Sindh or Balochistan).
const SEHAT_PROVINCES = ["islamabad", "ajk", "gb", "kp", "punjab"];

/** Scheme ids available in a province, in MENU order (1=nser ... 6=bus). */
export function regionSchemes(province) {
  return ["nser", "kafaalat", "taleemi", "nashonuma", "sehat", "bus"]
    .filter((id) => id !== "sehat" || SEHAT_PROVINCES.includes(province));
}
