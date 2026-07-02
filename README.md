# Sentinel Exchange

The real-time coordination layer connecting hospital networks before surplus expires and shortages escalate.

A full MERN stack application (MongoDB, Express, React, Node) with three working AI/ML features:
NLP-based urgency scoring, linear regression stockout forecasting, and statistical anomaly detection.

## Quick start

You need Node.js 18+ and either a local MongoDB install or a free MongoDB Atlas cluster.

### 1. Get a MongoDB connection

**Option A — Local MongoDB (recommended if you have it installed already)**
```bash
# macOS
brew install mongodb-community
brew services start mongodb-community

# Then your connection string is:
mongodb://127.0.0.1:27017/sentinel-exchange
```

**Option B — MongoDB Atlas (free, no local install needed)**
1. Create a free cluster at https://www.mongodb.com/cloud/atlas/register
2. Click "Connect" → "Drivers" → copy the connection string
3. Replace `<username>` and `<password>` with your database user credentials

### 2. Start the backend

```bash
cd server
npm install
cp .env.example .env
# edit .env:
#   - paste your MongoDB connection string into MONGODB_URI
#   - set AUDIT_SIGNING_KEY and WEBHOOK_MASTER_KEY to any long random strings
#     (the .env.example has placeholder dev values that work for local testing,
#     but generate real random values before any actual deployment)
npm run seed     # populates 4 hospitals + realistic demo signals
npm run dev      # starts on http://localhost:5000
```

The seed script now prints each hospital's API key and webhook secret to the
console — these are real bcrypt-hashed / AES-encrypted credentials, shown
once, exactly as they would be at real registration. Save them if you want to
test the authenticated webhook endpoint.

You should see:
```
[db] connected -> sentinel-exchange
Sentinel Exchange API running on http://localhost:5000
```

### 3. Start the frontend

In a second terminal:
```bash
cd client
npm install
cp .env.example .env
npm run dev      # starts on http://localhost:5173
```

Open http://localhost:5173 in your browser.

## What you'll see

- **Dashboard** — live network stats, critical shortages ranked by AI urgency score, anomaly-flagged matches
- **Report signal** — report a shortage/surplus; type a note like "ICU patients on insulin, only 4 vials left, needs by tonight" and watch the urgency score and label compute live, then watch the matching engine find compatible surplus across the network
- **Match review** — pharmacist verification workflow with full explainable score breakdown (medicine match, expiry window, distance, urgency, quantity fit) and any anomaly flags
- **Audit trail** — hash-chained, tamper-evident log of every action, with a live chain integrity check

## The three AI features

1. **NLP urgency scoring** (`server/src/services/urgencyNLP.js`) — a deterministic lexicon-and-weight pipeline that reads free-text shortage notes and extracts clinically meaningful urgency signals (ICU context, immediate timeframes, critical conditions, negation handling). Runs fully offline.

2. **Stockout forecasting** (`server/src/services/forecastingService.js`) — real least-squares linear regression on a hospital's daily stock history, extrapolating forward to predict days-until-stockout, with an R²-based confidence rating.

3. **Anomaly detection** (`server/src/services/anomalyDetection.js`) — z-score based statistical detection of suspicious match patterns: abnormal transfer quantities, near-expiry dumping, repeated hospital-pair routing, and round-number heuristics.

All three were verified with real test inputs during development (see conversation history) — the urgency scorer correctly distinguished a critical ICU note (score 10/10) from a routine restock note (score 0/10); the forecasting model achieved a perfect R²=1.0 fit on a synthetic steady-depletion dataset and correctly predicted 2 days to stockout; the anomaly detector correctly flagged a fabricated suspicious match on all four heuristics simultaneously.

## Architecture

```
client/          React + Vite frontend
  src/
    api/         Axios API client
    components/  Layout, reusable UI primitives
    pages/       Dashboard, ReportSignal, MatchReview, AuditTrail

server/          Express + Mongoose backend
  src/
    config/      MongoDB connection
    models/      Hospital, Signal, Match, Transfer, StockSnapshot, AuditLog
    services/    matchingEngine, urgencyNLP, forecastingService, anomalyDetection, auditService
    controllers/ Route handlers
    routes/      Express route definitions
    utils/       Seed script
```

## Security implementation (not just documented — built)

This MVP implements five concrete security controls, each verified with real
test cases during development (bcrypt hash/verify round-trip, AES-256-GCM
encrypt/decrypt round-trip, HMAC signature accept/reject on valid vs tampered
vs wrong-secret payloads, forged audit signature rejection, and control-character/length-flood handling on the AI input field — all passed):

1. **API keys are bcrypt-hashed, never stored in plaintext** (`services/securityService.js`). The raw key is shown to a hospital exactly once, at registration, and verified thereafter only by hash comparison.
2. **Webhook secrets are AES-256-GCM encrypted at rest**, not hashed — unlike API keys, verifying an inbound HMAC signature requires the raw secret on our side, so a one-way hash isn't viable here. This mirrors how Stripe and GitHub handle webhook signing secrets.
3. **The FHIR-style stock-push webhook is HMAC-signed and verified** (`controllers/webhookController.js`, `routes/webhookRoutes.js`) — a stolen or guessed webhook URL alone cannot inject fake stock data, since every push must carry a valid signature computed with that hospital's specific secret.
4. **The audit trail is both hash-chained and digitally signed.** The existing hash chain proves entries weren't edited after creation; a new HMAC signature on each entry additionally proves it was genuinely created by the application, not inserted directly into the database by someone bypassing the app layer.
5. **The AI urgency-scoring input is sanitized, length-capped, and gaming-resistant.** The free-text `notes` field — the most direct "untrusted input touches an algorithm" surface in the system — strips control characters, hard-caps at 500 characters, and limits how many keyword matches can contribute to the score, closing an adversarial-AI path where someone could stuff a routine report with crisis language to jump the matching queue.

Rate limiting is applied network-wide (signal reporting capped tighter than read endpoints, since the matching engine itself is an abuse target), and BOLA (Broken Object Level Authorization — OWASP API Security's #1 real-world risk) is addressed via the `requireApiKey` + `requireOwnHospital` middleware pair in `middleware/auth.js`.

The full security framework — mapped against HIPAA's Technical/Administrative/Physical safeguards, OWASP Top 10 (2025), and OWASP API Security Top 10 — including what's built vs. roadmapped, is documented separately in `SECURITY_FRAMEWORK.md`.

## API reference

| Method | Path | Description |
|---|---|---|
| POST | `/api/hospitals` | Register a hospital, returns an API key |
| GET | `/api/hospitals` | List hospitals |
| POST | `/api/signals` | Report a shortage/surplus — runs urgency scoring, forecasting, and matching |
| GET | `/api/signals` | List signals (filterable by type/status/medicine) |
| GET | `/api/matches` | List proposed matches with score breakdowns |
| POST | `/api/matches/:id/verify` | Pharmacist confirms lot number + expiry |
| POST | `/api/matches/:id/reject` | Reject a proposed match |
| POST | `/api/matches/:id/transfer` | Execute a verified transfer |
| POST | `/api/stock` | Record a daily stock snapshot (feeds forecasting) |
| GET | `/api/stock/forecast` | Get a standalone forecast for a hospital+medicine |
| POST | `/api/webhooks/stock-push` | **Authenticated + HMAC-signed.** Automated stock push from a hospital's own inventory system. Requires `X-API-Key` and `X-Webhook-Signature` headers. |
| GET | `/api/dashboard/summary` | Network-wide stats, critical shortages, anomalies |
| GET | `/api/dashboard/audit` | Audit trail entries + chain integrity check |

## Scope (matches the hackathon deck)

Built for non-controlled, shelf-stable medicines within a single trusted hospital network, exactly
as scoped in the pitch deck. Controlled-substance workflows, courier integration, and multi-network
interoperability are the documented Phase 2/3 roadmap — not claimed as built.
