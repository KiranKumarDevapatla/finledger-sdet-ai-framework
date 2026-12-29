# FinLedger AI — Senior SDET & AI Test Automation Framework

[![CI](https://github.com/KiranKumarDevapatla/finledger-sdet-ai-framework/actions/workflows/ci.yml/badge.svg)](https://github.com/KiranKumarDevapatla/finledger-sdet-ai-framework/actions/workflows/ci.yml)
[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/kirankumardevapatla/finledger-sdet-ai-framework?utm_source=readme&utm_medium=badge)

A full-stack fintech **System Under Test (FinLedger AI)** paired with an end-to-end **Playwright SDET & AI Test Automation Framework** combining **Service Object Model (API POM)**, **UI Page Object Model (`pages/`)**, isolated test-scoped fixtures, JSON Schema contract validation, OWASP API security testing, direct SQLite + `bcrypt` database assertions, AI endpoint evals, `k6` percentile load testing, Docker containerization, and GitHub Actions CI with live **Gemini AI failure triage**.

---

## Tech Stack

- **System Under Test (SUT):** Node.js 24 (`ESM`), Express 5, `node:sqlite`, `bcryptjs`, `jsonwebtoken`, Vanilla HTML/JS UI
- **API & Hybrid UI Automation:** `@playwright/test`, `@faker-js/faker`, `ajv`, `dotenv`
- **Performance & Containers:** `k6`, Docker (`mcr.microsoft.com/playwright:v1.66.1-noble`)
- **CI/CD & AI Failure Triage:** GitHub Actions (`.github/workflows/ci.yml`), Gemini API (`gemini-3.5-flash-lite`)

---

## Framework Architecture (API Service Objects + UI POM)

```mermaid
flowchart TD
    ApiTests["tests/api/*.spec.js (Auth, CRUD, Idempotency/BVA, OWASP, DB & AI Evals)"]
    HybridTests["tests/hybrid/06_hybrid_api_ui.spec.js (API Seed + waitForResponse + page.route)"]
    Fixtures["fixtures/apiFixtures.js (authClient, transferClient, aiClient, authSession)"]
    Pages["pages/DashboardPage.js (UI POM Locators & Actions)"]
    Factory["utils/transferFactory.js (Dynamic Faker Payloads)"]
    Assertions["utils/apiAssertions.js (Ajv, Content-Type, SLA)"]
    Schema["schemas/transfer.schema.json"]
    Auth["api/AuthClient.js"]
    Transfers["api/TransfersClient.js"]
    AI["api/AiClient.js"]
    Base["api/BaseApiClient.js (sendRequest, Timing, Error Logging)"]
    Server["app/server.js (FinLedger Express 5 REST API & UI)"]
    DB["app/db.js (SQLite Ledger & Users)"]
    Perf["perf/transfers_load.js (k6 Percentile SLAs)"]
    Triage["scripts/analyzeFailures.js (Secret Redaction + Gemini Root-Cause Triage)"]

    ApiTests --> Fixtures
    HybridTests --> Fixtures
    HybridTests --> Pages
    ApiTests --> Factory
    ApiTests --> Assertions
    Assertions --> Schema
    Fixtures --> Auth
    Fixtures --> Transfers
    Fixtures --> AI
    Auth --> Base
    Transfers --> Base
    AI --> Base
    Base --> Server
    Pages --> Server
    Perf --> Server
    Server --> DB
    ApiTests -. results.json .-> Triage
    HybridTests -. results.json .-> Triage
```

### Key Engineering Patterns

1. **Service Object Model + UI POM (`api/`, `pages/`)**
   - `BaseApiClient` centralizes `request.fetch(...)`, measures latency via `performance.now()` (`this.lastDurationMs`), logs `[API]` statuses/timings without leaking request options/secrets, and returns raw `APIResponse` objects so negative (`4xx`/`5xx`) tests assert exact error contracts.
   - `AuthClient`, `TransfersClient`, and `AiClient` encapsulate routes, query params, JWT headers, and `Idempotency-Key` headers.
   - `pages/DashboardPage.js` encapsulates UI locators, `localStorage` JWT auth injection (`page.addInitScript`), and dashboard transfer actions.

2. **Lazy Test-Scoped Fixtures & Isolated Data (`fixtures/`, `utils/`)**
   - `apiFixtures.js` injects `authClient`, `transferClient`, `aiClient`, and `authSession` (each test gets its own newly registered user with a `100000`-cent starting balance, eliminating shared-state race conditions across parallel workers).
   - `transferFactory.js` creates fresh Faker payloads per invocation; `apiAssertions.js` shares a single `Ajv` instance against `schemas/transfer.schema.json`.

3. **AI Failure Triage & CI Quality Gate (`scripts/analyzeFailures.js`)**
   - Recursively walks Playwright's `test-results/results.json`, categorizes failures (`Auth Failure`, `Backend 5xx`, `Schema / Contract Drift`, `Timeout / Network`, `Assertion Mismatch`), redacts `Bearer` tokens and JSON secrets (`password`, `token`, `secret`, `apiKey`), queries Gemini (`gemini-3.5-flash-lite`) when `GEMINI_API_KEY` is configured (falling back cleanly to redacted prompt output), and exits non-zero (`process.exitCode = 1`) so CI gates are never masked.

---

## Project Structure

```text
playwright-sdet-ai-capstone/
├── .github/workflows/
│   └── ci.yml                                  # 3-job CI: Playwright + AI triage, k6 load, Docker build
├── api/
│   ├── BaseApiClient.js                        # Shared HTTP wrapper, SLA timer & safe logging
│   ├── AuthClient.js                           # /api/auth/* & /api/accounts/me
│   ├── TransfersClient.js                      # /api/transfers/* CRUD & Idempotency-Key
│   └── AiClient.js                             # /api/openapi.json & /api/ai/risk-assess
├── pages/
│   └── DashboardPage.js                        # FinLedger Web UI Page Object
├── app/
│   ├── db.js                                   # SQLite schema & seeded accounts
│   ├── server.js                               # FinLedger Express 5 REST API
│   └── public/index.html                       # FinLedger web interface
├── fixtures/
│   └── apiFixtures.js                          # Custom test-scoped Playwright DI fixtures
├── schemas/
│   └── transfer.schema.json                    # Transfer JSON Schema contract
├── utils/
│   ├── apiAssertions.js                        # Ajv validator, Content-Type & SLA helpers
│   └── transferFactory.js                      # Dynamic per-call Faker payload factory
├── perf/
│   └── transfers_load.js                       # k6 ramp stages & p(95)/p(99) SLA checks
├── scripts/
│   └── analyzeFailures.js                      # Secret-redacted Playwright -> Gemini failure triage
├── tests/
│   ├── api/
│   │   ├── 01_auth_and_headers.spec.js         # Registration, login SLA, no-store headers, 401 checks
│   │   ├── 02_transfers_crud.spec.js           # Isolated 5-method CRUD lifecycle + balance verification
│   │   ├── 03_idempotency_bva_schema.spec.js   # Ajv schema, Idempotency-Key replay & 6-case BVA loop
│   │   ├── 04_security_owasp.spec.js           # BOLA/IDOR (403), Mass Assignment, Brute-Force 429
│   │   └── 05_db_contract_ai_evals.spec.js     # Parameterized SQLite + bcrypt, OpenAPI & AI guardrails
│   └── hybrid/
│       └── 06_hybrid_api_ui.spec.js            # API-seeded UI, waitForResponse() & page.route() 500 mock
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── package.json
└── playwright.config.js
```

---

## Getting Started

### 1. Install Dependencies & Browser
```bash
npm install
npx playwright install chromium
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env`:
```env
PORT=3000
BASE_URL=http://localhost:3000
JWT_SECRET=finledger-local-dev-secret-change-in-ci
DB_PATH=./app/finledger.db
GEMINI_API_KEY=
```

### 3. Run Tests, Load Checks & Failure Triage
```bash
# Run the full 26-test suite (23 API + 3 Hybrid UI+API)
npx playwright test

# Run individual Playwright projects
npm run test:api
npm run test:hybrid

# Run AI Failure Triage against test-results/results.json
npm run triage

# Run k6 load test (start FinLedger first with npm run start:app)
k6 run --stage 5s:5 --stage 10s:10 --stage 5s:0 perf/transfers_load.js

# Build & run inside Docker
docker build -t finledger-sdet-ai .
docker run --rm finledger-sdet-ai
```

---

## Verified Test & Quality Coverage

- **26 Playwright Automated Tests (`23` API + `3` Hybrid UI+API)**
  - `01_auth_and_headers.spec.js` (3): Register (`201`, `Cache-Control: no-store`, no `password_hash`), Login SLA (`< 1000ms`), `401` invalid/missing JWT
  - `02_transfers_crud.spec.js` (5): Isolated `POST` + balance deduction, `GET` by ID + `?status=completed`, `PUT`, `PATCH` partial field retention, `DELETE` + `404` persistence
  - `03_idempotency_bva_schema.spec.js` (8): Strict Ajv schema validation, `Idempotency-Key` duplicate prevention (`201` → `200`, single debit), 6-case BVA loop (`0`, `-1`, `100001` `422`, invalid currency, short ref, lower bounds)
  - `04_security_owasp.spec.js` (3): BOLA/IDOR `403` across `GET`/`PUT`/`PATCH`/`DELETE`, Mass Assignment (`role`/`balance_cents` tampering blocked), Brute-force rate limit (`429` on 11th failed login) & `X-Powered-By` disabled
  - `05_db_contract_ai_evals.spec.js` (4): Parameterized `node:sqlite` + `bcryptjs` hash verification, DB transfer persistence, `/api/openapi.json` contract, AI risk scoring + prompt-injection guardrail (`400`)
  - `06_hybrid_api_ui.spec.js` (3): API-seeded transfer rendered via UI (`localStorage` token shortcut), race-free `page.waitForResponse()`, deterministic `500` error banner via `page.route()`
- **Performance (`k6`):** `100%` check pass rate (`227/227` checks across 113 iterations), `p(95) = 6.38ms`, `p(99) = 13.4ms`, `0.00%` failed requests
- **CI/CD & AI Triage:** 3-job GitHub Actions pipeline + secret-redacted Gemini root-cause triage verified against live Playwright failure reports
