import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "hd-test-"));
process.env.HAQ_SECRET = "test-secret";
process.env.HAQ_LLM = "off";
process.env.SMS_MODE = "mock"; // never send real SMS from tests, whatever .env says

const { screen, nextQuestions, coerceField, buildChecklist } = await import("../src/schemes.js");
const { encrypt, decrypt, normalizeCnic, maskCnic, normalizePhone } = await import("../src/crypto.js");
const { parseIncoming, toSmsText } = await import("../src/sms.js");

const poorFamily = {
  province: "punjab", applicant_gender: "female", household_size: 6, monthly_income: 15000, has_cnic: true,
  in_nser_survey: "unknown", receives_kafaalat: "no", govt_employee_in_house: false, owns_car: false,
  children_school_age: 3, pregnant_or_child_under2: true, disability_in_house: false, undergrad_public_university: false,
};
const by = (rs, id) => rs.find((r) => r.id === id);

test("low-income family: Kafaalat, Taleemi, Nashonuma worth checking; survey is first step", () => {
  const rs = screen(poorFamily);
  assert.equal(by(rs, "kafaalat").status, "worth_checking");
  assert.equal(by(rs, "taleemi").status, "worth_checking");
  assert.equal(by(rs, "nashonuma").status, "worth_checking");
  assert.equal(by(rs, "nser").status, "first_step");
  assert.equal(by(rs, "bus").status, "unlikely");
});

test("government employee or car owner: Kafaalat unlikely, and dependants follow", () => {
  const rs = screen({ ...poorFamily, govt_employee_in_house: true });
  assert.equal(by(rs, "kafaalat").status, "unlikely");
  assert.equal(by(rs, "taleemi").status, "unlikely");
  assert.equal(by(rs, "nashonuma").status, "unlikely");
});

test("already enrolled is reported as enrolled", () => {
  const rs = screen({ ...poorFamily, receives_kafaalat: "yes", in_nser_survey: "yes" });
  assert.equal(by(rs, "kafaalat").status, "enrolled");
  assert.equal(by(rs, "nser").status, "enrolled");
});

test("missing answers produce need_info, never a guess", () => {
  const rs = screen({});
  assert.equal(by(rs, "kafaalat").status, "need_info");
  assert.deepEqual(by(rs, "kafaalat").missing.sort(), ["has_cnic", "household_size", "monthly_income"]);
  assert.equal(by(rs, "sehat").status, "need_info");
});

test("scholarship uses the Rs 45,000 official limit", () => {
  assert.equal(by(screen({ ...poorFamily, undergrad_public_university: true, monthly_income: 45000 }), "bus").status, "worth_checking");
  assert.equal(by(screen({ ...poorFamily, undergrad_public_university: true, monthly_income: 45001 }), "bus").status, "unlikely");
});

test("'pata nahi' counts as answered, so the question is not repeated", () => {
  assert.ok(!nextQuestions({ in_nser_survey: "unknown" }).includes("in_nser_survey"));
  assert.ok(nextQuestions({}).includes("in_nser_survey"));
});

test("field coercion", () => {
  assert.deepEqual(coerceField("has_cnic", "haan"), { ok: true, value: true });
  assert.deepEqual(coerceField("monthly_income", "15,000"), { ok: true, value: 15000 });
  assert.equal(coerceField("province", "mars").ok, false);
  assert.equal(coerceField("household_size", "0").ok, false);
});

test("checklist de-duplicates documents and never states cash amounts", () => {
  const cl = buildChecklist(screen(poorFamily));
  assert.equal(new Set(cl.documents).size, cl.documents.length);
  assert.ok(cl.steps.length >= 3);
  // Cash amounts change and sources disagree, so documents and steps must not quote any.
  assert.ok(!/Rs\.?\s?\d/.test(JSON.stringify(cl.documents)));
  assert.ok(!cl.steps.some((s) => /Rs\.?\s?\d/.test(s.how_en + s.how_ur)));
});

test("encryption round-trip and masking", () => {
  const c = encrypt("3520212345678");
  assert.notEqual(c, "3520212345678");
  assert.equal(decrypt(c), "3520212345678");
  assert.equal(normalizeCnic("35202-1234567-8"), "3520212345678");
  assert.equal(normalizeCnic("123"), null);
  assert.equal(maskCnic("3520212345678"), "35202-*******-8");
  assert.equal(normalizePhone("0300 1234567"), "+923001234567");
  assert.equal(normalizePhone("+92 300 1234567"), "+923001234567");
  assert.equal(normalizePhone("12345"), null);
});

test("SMS webhook parsing (sms:received envelope)", () => {
  const p = parseIncoming({ event: "sms:received", payload: { message: "HAAN", sender: "+923001234567" } });
  assert.deepEqual(p, { from: "+923001234567", text: "HAAN", id: null });
  assert.equal(parseIncoming({ event: "sms:sent", payload: {} }), null);
  assert.ok(toSmsText("x".repeat(1000)).length <= 480);
});

const bot = await import("../src/smsbot.js");
const db = await import("../src/db.js");

test("SMS: strangers and short codes are ignored until they opt in with HAQ", async () => {
  assert.ok((await bot.handleCitizenSms("HBL", "Your OTP is 1234")).ignored);
  assert.ok((await bot.handleCitizenSms("03001112223", "salam bhai kahan ho")).ignored);
  assert.equal((await bot.handleCitizenSms("03001112223", "HAQ")).handled, "menu");
  assert.equal((await bot.handleCitizenSms("03001112223", "2")).handled, "details");
});

test("SMS: full screening, numbers stay numbers, CNIC never stored in clear", async () => {
  const n = "03007776665";
  await bot.handleCitizenSms(n, "HAQ CHECK");
  // province=1, gender=1, household=3 (a number, not option 3), income, cnic yes, nser no, kafaalat no, govt no, car no, kids 2, preg no, disability no, uni no
  for (const m of ["1", "1", "3", "12000", "1", "2", "2", "2", "2", "2", "2", "2", "2"]) await bot.handleCitizenSms(n, m);
  let u = db.findUserByPhone(n);
  assert.equal(u.profile.household_size, 3);
  assert.equal(u.profile.province, "punjab");
  assert.equal(u.profile._stage, "awaiting_cnic");
  await bot.handleCitizenSms(n, "35202-1234567-8");
  assert.equal(db.listActions({ userId: u.id, status: "pending" }).length, 1);
  await bot.handleCitizenSms(n, "HAAN");
  assert.equal(db.listActions({ userId: u.id })[0].status, "waiting_reply");
  assert.ok(!JSON.stringify([db.getChat(u.id), db.listOutbox(500)]).includes("3520212345678"));
  assert.ok(!JSON.stringify(db.getChat(u.id)).includes("35202-1234567-8"));
});

test("SMS chunks never exceed the limit or lose text", () => {
  const long = Array.from({ length: 80 }, (_, i) => "word" + i).join(" ");
  const parts = bot.chunk(long, 100);
  assert.ok(parts.every((p) => p.length <= 100));
  assert.equal(parts.join(" "), long);
});

const { detectProvince, regionSchemes, nextQuestions: nextQs } = await import("../src/schemes.js");

test("regions: place words map to provinces, longest match wins", () => {
  assert.deepEqual(detectProvince("HAQ Lahore"), { province: "punjab", place: "lahore" });
  assert.equal(detectProvince("karachi").province, "sindh");
  assert.equal(detectProvince("mirpurkhas").province, "sindh");
  assert.equal(detectProvince("mirpur khas").province, "sindh");
  assert.equal(detectProvince("mirpur").province, "ajk");
  assert.equal(detectProvince("haq peshawar").province, "kp");
  assert.equal(detectProvince("Quetta").province, "balochistan");
  assert.equal(detectProvince("Islamabad").province, "islamabad");
  assert.equal(detectProvince("Muzaffarabad").province, "ajk");
  assert.equal(detectProvince("Gilgit").province, "gb");
  assert.equal(detectProvince("لاہور").province, "punjab");
  assert.equal(detectProvince("hello"), null);
  assert.equal(detectProvince("2gb ka data"), null);     // digits are not a boundary
});

test("regions: Sehat Card is not offered in Sindh or Balochistan", () => {
  assert.ok(!regionSchemes("sindh").includes("sehat"));
  assert.ok(!regionSchemes("balochistan").includes("sehat"));
  assert.ok(regionSchemes("punjab").includes("sehat"));
  assert.deepEqual(regionSchemes("sindh"), ["nser", "kafaalat", "taleemi", "nashonuma", "bus"]);
});

test("regions: HAQ <place> stores the province and replies with the scheme list", async () => {
  const n = "03005556667";
  assert.equal((await bot.handleCitizenSms(n, "HAQ Peshawar")).handled, "region");
  const u = db.findUserByPhone(n);
  assert.equal(u.profile.province, "kp");
  assert.equal(db.getUser(u.id).profile.province, "kp");
});

test("regions: CHECK after a region keeps the province, so it is not asked again", async () => {
  const n = "03005556668";
  await bot.handleCitizenSms(n, "HAQ Lahore");
  await bot.handleCitizenSms(n, "CHECK");
  const u = db.findUserByPhone(n);
  assert.equal(u.profile.province, "punjab");
  assert.ok(!nextQs(u.profile).includes("province"));
});

test("regions: regionSms lists this province's schemes, numbered as in MENU, under 450 chars", () => {
  const lahore = bot.regionSms("punjab", "lahore");
  const karachi = bot.regionSms("sindh", "karachi");
  assert.match(lahore, /^Lahore \(Punjab\) ke liye sarkari schemes:/);
  assert.match(lahore, /^5 SEHAT CARD .*\(pehle confirm karein\)$/m);
  assert.match(lahore, /^6 SCHOLARSHIP/m);
  assert.match(karachi, /^Karachi \(Sindh\) ke liye/);
  assert.match(karachi, /^1 BISP SURVEY/m);
  assert.match(karachi, /^6 SCHOLARSHIP/m);
  assert.ok(!/SEHAT/.test(karachi));
  for (const p of ["punjab", "sindh", "kp", "balochistan", "islamabad", "ajk", "gb"]) {
    assert.ok(bot.regionSms(p, null).length <= 450, `${p} too long`);
  }
  assert.ok(!/Rs\.?\s?\d/.test(lahore + karachi));     // no cash amounts
});

test("MENU mentions the region feature and stays short", () => {
  assert.match(bot.SMS_MENU, /HAQ <shehar> = apne ilaqe ki schemes/);
  assert.ok(bot.SMS_MENU.length <= 420);
});

test("SMS: BISP reply event is answered (no crash in guided event branch)", async () => {
  const ag = await import("../src/agent.js");
  const u = db.createUser("sms");
  db.setPhone(u.id, "+923001112299");
  const out = await ag.handleEvent(u.id, "BISP replied to action #1. Official 8171 reply text: \"\"\"test\"\"\"", "sms");
  assert.ok(Array.isArray(out));
  assert.equal(db.getUser(u.id).profile._stage, "awaiting_reminder");
});
