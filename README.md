# FinLedger AI — Playwright SDET & API Automation Framework

[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/kirankumardevapatla/finledger-sdet-ai-framework?utm_source=readme&utm_medium=badge)

A full-stack fintech **System Under Test (FinLedger AI)** paired with a modular **Playwright Test Automation Framework** built using the **Service Object Model (API POM)**, isolated test-scoped fixtures, JSON Schema contract validation, data-driven boundary testing, and OWASP API security checks.

---

## Tech Stack

- **System Under Test (SUT):** Node.js (`ESM`), Express 5, `node:sqlite`, `bcryptjs`, `jsonwebtoken`, Vanilla HTML/JS UI
- **Automation & Validation:** `@playwright/test`, `@faker-js/faker`, `ajv`, `dotenv`
- **Reporters:** Playwright HTML Report (`playwright-report/`) + Machine-Readable JSON Report (`test-results/results.json`)

---

## Framework Architecture (Service Object Model / API POM)

This framework applies **Page Object Model (POM)** design principles to API automation so tests express business assertions instead of raw HTTP URLs, headers, or setup boilerplate:

```mermaid
flowchart TD
    Tests["tests/api/*.spec.js (Auth, CRUD, Idempotency/BVA, OWASP Security)"]
    Fixtures["fixtures/apiFixtures.js (authClient, transferClient, authSession)"]
    Factory["utils/transferFactory.js (Dynamic Faker Payloads)"]
    Assertions["utils/apiAssertions.js (Ajv, Content-Type, SLA)"]
    Schema["schemas/transfer.schema.json"]
    Auth["api/AuthClient.js"]
    Transfers["api/TransfersClient.js"]
    Base["api/BaseApiClient.js (sendRequest, Timing, Error Logging)"]
    Server["app/server.js (FinLedger Express 5 REST API)"]
    DB["app/db.js (SQLite Ledger & Users)"]

    Tests --> Fixtures
    Tests --> Factory
    Tests --> Assertions
    Assertions --> Schema
    Fixtures --> Auth
    Fixtures --> Transfers
    Auth --> Base
    Transfers --> Base
    Base --> Server
    Server --> DB
```

### Design Layers Explained

1. **Base Client (`api/BaseApiClient.js`)**
   - Centralizes `request.fetch(...)`, measures execution latency via `performance.now()` (`this.lastDurationMs`), logs `[API]` status/timings, and logs `[API ERROR]` details when `!response.ok()`.
   - Returns the raw `APIResponse` unconditionally without throwing on 4xx/5xx so negative, validation, and security specs can assert exact error contracts.

2. **Service Clients (`api/AuthClient.js`, `api/TransfersClient.js`)**
   - Encapsulate endpoint URLs, request payloads, query params, conditional `Authorization: Bearer <token>` headers, and optional `Idempotency-Key` headers.
   - Equivalent to Page Objects in UI testing: if an endpoint changes, only the client method changes.

3. **Custom Playwright Fixtures (`fixtures/apiFixtures.js`)**
   - Exports `test` and `expect` with 3 lazy, test-scoped fixtures:
     - `authClient`: `new AuthClient(request)`
     - `transferClient`: `new TransfersClient(request)`
     - `authSession`: Registers a unique `faker` customer (`100000` cents starting balance) and logs in to provide `{ token, user }` per test—preventing shared-account balance collisions across parallel workers.

4. **Test Data Factory & Contract Helpers (`utils/`, `schemas/`)**
   - `utils/transferFactory.js` generates a fresh transfer object on every call to `buildTransferPayload(overrides)` (zero shared module state).
   - `utils/apiAssertions.js` shares a single `Ajv({ allErrors: true })` instance and provides `assertValidSchema`, `assertJsonContentType`, and `assertResponseTime`.
   - `schemas/transfer.schema.json` enforces strict types, enums, lengths, nullable `idempotency_key`, and `additionalProperties: false`.

---

## Project Structure

```text
playwright-sdet-ai-capstone/
├── api/
│   ├── BaseApiClient.js                # Shared HTTP wrapper, SLA timer & safe logging
│   ├── AuthClient.js                   # /api/auth/* & /api/accounts/me client
│   └── TransfersClient.js              # /api/transfers/* CRUD & Idempotency client
├── app/
│   ├── db.js                           # SQLite schema & seeded test accounts
│   ├── server.js                       # FinLedger Express 5 REST API
│   └── public/index.html               # FinLedger web interface
├── fixtures/
│   └── apiFixtures.js                  # Custom test-scoped DI fixtures
├── schemas/
│   └── transfer.schema.json            # Transfer response JSON Schema contract
├── utils/
│   ├── apiAssertions.js                # Ajv schema, Content-Type & SLA assertions
│   └── transferFactory.js              # Parallel-safe dynamic Faker data factory
├── tests/
│   └── api/
│       ├── 01_auth_and_headers.spec.js         # Registration, login SLA, no-store headers, 401 checks
│       ├── 02_transfers_crud.spec.js           # Isolated 5-method CRUD lifecycle + balance verification
│       ├── 03_idempotency_bva_schema.spec.js   # Ajv schema, Idempotency-Key deduplication & BVA loop
│       └── 04_security_owasp.spec.js           # OWASP API1 BOLA / IDOR protection across CRUD
├── .env.example                        # Environment template
├── .gitignore                          # Excludes .env, *.db, node_modules, reports
├── package.json
└── playwright.config.js                # Dual projects (api, hybrid) + managed webServer
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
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

### 3. Run the FinLedger App Manually (Optional)
Playwright automatically starts and health-checks `http://localhost:3000/api/health` via `webServer` in `playwright.config.js`, or you can start it directly:
```bash
npm run start:app
```

### 4. Execute Tests
```bash
# Run the full API test suite (17 tests across 4 parallel workers)
npm run test:api

# Or via Playwright CLI
npx playwright test --project=api
```

---

## Current Test Coverage (17 Verified API Tests)

- **Auth & Security Headers (`01_auth_and_headers.spec.js`)**
  - Customer registration (`201`), `Cache-Control: no-store`, and `password_hash` exclusion
  - Login (`200`), JWT issuance, `no-store` verification, and `< 1000ms` SLA check
  - Missing & invalid JWT rejection (`401`)
- **Transfers CRUD & API Chaining (`02_transfers_crud.spec.js`)**
  - `POST /api/transfers` (`201`) + sender balance deduction via `/api/accounts/me`
  - `GET /api/transfers/:id` & filtered `?status=completed` list verification
  - `PUT` full replacement vs `PATCH` partial field preservation
  - `DELETE` (`204`) followed by `404` persistence check
- **Contract, Idempotency & Boundary Analysis (`03_idempotency_bva_schema.spec.js`)**
  - Strict Ajv JSON Schema, `application/json` header, and latency checks
  - `Idempotency-Key` replay protection (`201` → `200` with identical ID and single debit)
  - 6-case data-driven BVA loop (`0`, `-1`, `100001` over-balance `422`, invalid currency, short reference, valid lower bounds)
- **OWASP API Security (`04_security_owasp.spec.js`)**
  - Broken Object Level Authorization (BOLA / IDOR): attacker account blocked with `403` across `GET`, `PUT`, `PATCH`, and `DELETE`

---

## Planned Capstone Additions

- **Security Completion:** Mass Assignment (`role`/`balance_cents` tampering) & Brute-force Rate Limiting (`429`) in `04_security_owasp.spec.js`
- **Database, Contract & AI Evals:** Direct parameterized `node:sqlite` + `bcryptjs` checks, `/api/openapi.json` verification, and `/api/ai/risk-assess` prompt-injection guardrails
- **Hybrid API + UI + UI POM (`pages/`, `tests/hybrid/`):** API-seeded UI sessions, `page.waitForResponse()`, and `page.route()` deterministic error-state verification
- **Performance, Containers & CI/CD AI Triage:** `k6` percentile SLA script, `Dockerfile`, GitHub Actions workflow, and Gemini failure-analysis script (`scripts/analyzeFailures.js`)
