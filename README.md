# Haq Dost — حق دوست

**An AI agent that gets low-income Pakistani families to the government support they're entitled to, and keeps a human in charge of anything that matters.**

Softcom '27 Hackathon · Theme: *Agentic AI for Humanity* · Inspired by [mRelief](https://www.ycombinator.com/companies/mrelief) (YC W16), which does this for US food benefits by SMS.

**Website:** https://alimusavi8.github.io/HAQ-Dost/ · **Live service:** https://haq-dost.onrender.com · **SMS:** text `HAQ <your city>` to 0343-5486095

## The user

A woman like *Shazia*, near Multan: six people at home, about Rs 15,000 a month, one basic Android phone. She has heard of "BISP" but doesn't know if her household is in the survey, which schemes exist, what papers to carry, or whether the man asking for Rs 2,000 to "register" her is real. Each scheme has its own office, code and rules; nothing ties them together.

## What the agent does (one run)

1. **Plans**: shows a visible step-by-step plan that updates as it works.
2. **Asks**: one question at a time, with big tap-able answers or voice (Urdu speech input, read-aloud on every message). No account, no password.
3. **Screens**: a deterministic rules engine checks six schemes (NSER survey, Kafaalat, Taleemi Wazaif, Nashonuma, Sehat Card, Benazir Undergraduate Scholarship). The LLM never decides eligibility.
4. **Builds the checklist**: de-duplicated documents and where to go, in Roman Urdu/Urdu/English, with a fraud warning.
5. **Acts, with permission**: proposes texting her CNIC to BISP's official **8171** service to get her *real* status. Nothing is sent until she taps **"Haan, bhej dein"** (or replies HAAN by SMS).
6. **Closes the loop**: the SMS goes out through an Android phone acting as the gateway; 8171's reply comes back by webhook, and the agent explains it in plain words.
7. **Follows up**: schedules an SMS reminder for the office visit and, with approval, texts her the checklist.
8. **Hands off**: fraud, emergencies, confusion or failures go to a human volunteer on the coordinator dashboard.

## Autonomy policy

| The agent does on its own | Needs a human "yes" |
|---|---|
| plan, ask questions, save answers, run the screener, build the checklist, save phone (with consent), schedule a reminder to the user's own phone, hand off to a volunteer | **send the CNIC to 8171** (personal data to a third party) · **send the checklist SMS** · a coordinator must close every hand-off |

The model can't approve its own actions: approvals only arrive from the user's button or SMS reply, or from the coordinator dashboard.

## Safety and data

- CNIC, phone and profile are **AES-256-GCM encrypted** at rest; phone lookups use an HMAC. The CNIC is masked everywhere it's displayed or logged, including the SMS outbox.
- No accounts. Sessions use an HttpOnly cookie. "Delete all my data" works in one tap, and inactive data is purged after 30 days.
- The app never states cash amounts (sources conflict, and they change) and never promises eligibility. 8171 is the authority.
- **Fail-safe**: if the LLM is unavailable or refuses, the same tools run in a guided rule-based flow, so the user never hits a dead end. Failed actions are reported and handed to a person.
- No API keys in code. Rate limiting protects the LLM budget.

## Run it

```bash
npm install
cp .env.example .env      # optional: add ANTHROPIC_API_KEY for the Claude agent
npm start                 # http://localhost:3000   coordinator: /admin (token printed in the log)
npm test
```

Docker: `docker build -t haq-dost . && docker run -p 3000:3000 -e HAQ_SECRET=... -e ADMIN_TOKEN=... haq-dost`

### Connect the SMS gateway (Android phone)

1. Install **SMS Gateway for Android** (sms-gate.app) on a phone with a SIM. Enable *Local server* (or *Cloud server*).
2. Set `SMS_MODE=android`, `SMS_GATEWAY_URL`, `SMS_GATEWAY_USER` and `SMS_GATEWAY_PASS`.
3. In `/admin` → *SMS gateway*, register the webhook with your server's public URL. Incoming SMS arrive at `/api/sms/incoming`, and signatures are verified if `SMS_WEBHOOK_SECRET` is set.

Now a family with **no smartphone** can use Haq Dost entirely by SMS: they text the gateway number and answer with numbers, HAAN or NAHI.

## Architecture

```
 Citizen (web: voice/tap)  ─┐                          ┌─ Rules engine (schemes.js) — decides eligibility
 Citizen (any phone: SMS) ──┼─> Express API ─> Agent ──┼─ Tools (tools.js) — plan, ask, screen, checklist, reminders
 Android SMS gateway  <─────┘       │        (Claude    └─ Approval queue (actions.js) ──> SMS to 8171 / user
                                    │      tool loop, or                    ▲
 Coordinator dashboard ─────────────┘      guided flow)                     └── user tap / SMS "HAAN" / coordinator
                     SQLite (node:sqlite), encrypted fields · run log of every step
```

- `src/agent.js`: a manual Claude tool-use loop (`claude-opus-5-5`, adaptive thinking, strict tools, server-side refusal fallback), plus the guided fallback.
- `src/schemes.js`: scheme catalog, screening rules and documents (reviewed 2026-12-05).
- `src/actions.js`: approvals, execution, 8171 reply matching and reminders.
- `src/sms.js`: the SMS Gateway for Android adapter, plus a mock mode.
- `public/`: no-build vanilla UI (~40 KB total), and the coordinator dashboard at `/admin`.

## Honest limits

- The screener is a guide, not BISP's formula (the PMT formula isn't public). Only 8171 and the Tehsil office decide.
- The 8171 reply format isn't documented, so the agent relays the reply verbatim and explains it rather than parsing it rigidly.
- Replies are matched first-in, first-out while one gateway number is shared: fine for a pilot, but production needs a per-request number or an official API.
- Sehat Card rules differ by province and changed in 2025–26, so the app tells users to confirm before admission.
