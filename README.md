# WhiteBank Lending — MVP

A staff web application that takes a **personal loan from application to booking** for
WhiteBank, a fictional Philippine bank: application capture, automated credit decision, referral
review and approval within authority limits, e-signature, booking with maker-checker, and the
repayment schedule, with an audit trail across all of it.

Built for the **AI'm Ready Product Engineer Challenge**.

> **Simulated services, synthetic data.** The credit bureau, KYC/AML, core banking, e-signature
> and disbursement are simulated inside this repository. No real provider is called, and no real
> money, credit data or personal data is used.

**Design reasoning** (architecture, lifecycle, decision rules, security boundaries, money and
rounding, duplicate protection, trade-offs, limitations) is in the Product and Technical Design
Notes submitted with this repository.

---

## Stack

| Layer   | Technology                                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------ |
| API     | Node 22, NestJS 11, TypeScript 5, TypeORM 0.3 on PostgreSQL 15+, class-validator, Swagger, `decimal.js`, RFC 9457 errors |
| Web     | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui on Radix, react-hook-form + Zod, TanStack Query, next-intl               |
| Tooling | pnpm 9 workspaces, Turborepo, OpenSpec, Claude Code                                                                      |
| Tests   | Jest (API unit and e2e against Postgres), Vitest + Testing Library (backoffice)                                          |

---

## Quick start

**Prerequisites:** Node.js 22+, pnpm 9 (`corepack enable && corepack prepare pnpm@9.15.9 --activate`),
PostgreSQL 15+.

```bash
# 1. Install
pnpm install

# 2. Databases
createdb whitebank_lending          # the app
createdb whitebank_lending_test     # e2e tests (wiped on every run)

# 3. Environment
cp apps/api/.env.example apps/api/.env
cp apps/backoffice/.env.example apps/backoffice/.env.local
#    then set AUTH_SECRET in apps/api/.env:  openssl rand -hex 32

# 4. Migrate and seed (idempotent)
pnpm db:setup

# 5. Run
pnpm dev
```

| App                    | URL                                                      |
| ---------------------- | -------------------------------------------------------- |
| Backoffice (staff app) | http://localhost:3001                                    |
| API                    | http://localhost:3000                                    |
| Swagger UI             | http://localhost:3000/docs (when `SWAGGER_ENABLED=true`) |

Sign in at http://localhost:3001/login: pick an account from the dropdown. The password for every
demo account is **`12345678`**.

**Optional demo history:** `pnpm --filter @whitebank/api db:demo-history` adds about 40 synthetic
applications over the last 60 days for the Dashboard and reports. It needs every simulator set to
Working, and runs once per database.

---

## Demo accounts

All synthetic (`@whitebank.test`), password **`12345678`**.

| Name               | Email                           | Role                                 |
| ------------------ | ------------------------------- | ------------------------------------ |
| **Paolo Tan**      | `paolo.tan@whitebank.test`      | Loan officer                         |
| **Ben Ocampo**     | `ben.ocampo@whitebank.test`     | Approver, limit ₱100,000             |
| **Rina Aquino**    | `rina.aquino@whitebank.test`    | Approver, limit ₱1,000,000           |
| **Marco Bautista** | `marco.bautista@whitebank.test` | Loan operations (booking maker)      |
| **Lara Gomez**     | `lara.gomez@whitebank.test`     | Loan operations supervisor (checker) |
| **Leo Santiago**   | `leo.santiago@whitebank.test`   | Tenant administrator                 |
| **Diane Yu**       | `diane.yu@whitebank.test`       | Compliance / audit (read-only)       |

**Applicants:** Maria Santos (auto-approves), Joel Reyes (referred), Rosa Villanueva (sanctions
knockout). **Product:** Personal loan, ₱20,000–₱500,000, 6–36 months.

---

## Demo walkthrough

**F1: auto-approved (Maria Santos)**

1. **Paolo**: Applications › New application. Maria Santos, ₱150,000, 24 months, income ₱78,000.
   The result is **approved** (score 746, ₱8,050.00 a month), and the disclosure is signed
   automatically.
2. **Marco**: Closing › Booking › **Request booking**.
3. **Lara**: Closing › Booking › **Release**. The loan is **booked**.
4. On the case, open the Decision, Repayment schedule and History tabs.

**F2: referred (Joel Reyes)**

1. **Paolo** submits Joel Reyes, ₱200,000, 36 months, income ₱60,000. The result is **referred**
   (`REF_GREY_ZONE`, `REF_THIN_FILE`).
2. **Paolo**: Work › Queues. He reviews the case and recommends a **counter-offer** of ₱120,000
   over 36 months.
3. **Ben** (limit ₱100,000) tries to approve and is refused with `authority_exceeded`. **Rina**
   approves.
4. **Marco** requests the booking and **Lara** releases it.

**Failure cases.** As **Leo**, go to Configuration › Simulated services and switch a service to
Outage or Timeout:

- **Credit bureau set to Outage:** a new application is **referred** for manual review
  (`REF_BUREAU_UNAVAILABLE`), never declined.
- **Core booking set to Timeout:** the release fails (`booking_failed`) after core opened the
  account. Switch it back to Working and retry: the same idempotency key returns the existing
  account, so there is one loan account and one disbursement.

---

## Simulated services

| Service                                       | Port (`packages/contracts`)                 | Adapter (`apps/api/src/adapters`)                       | Start mode                    |
| --------------------------------------------- | ------------------------------------------- | ------------------------------------------------------- | ----------------------------- |
| Credit bureau                                 | `CreditBureau`                              | `simulated-credit-data.ts`                              | `SIMULATED_BUREAU_MODE`       |
| KYC and AML                                   | `KycAmlCheck`                               | `simulated-credit-data.ts`                              | `SIMULATED_KYC_MODE`          |
| Core banking: customer profile, catalogue     | `CoreCustomerProfile`, `CoreProductCatalog` | `simulated-credit-data.ts`, `simulated-core-catalog.ts` | `SIMULATED_CORE_MODE`         |
| Core banking: booking, disbursement, schedule | `CoreLoanBooking`                           | `simulated-core-booking.ts`                             | `SIMULATED_CORE_BOOKING_MODE` |
| E-signature                                   | `ESignature`                                | `simulated-e-signature.ts`                              | `SIMULATED_ESIGN_MODE`        |

Each one starts in the mode set by its environment variable (`ok`, `outage` or `timeout`). The
tenant admin can switch it at runtime under Configuration › Simulated services, and every switch
is audited.

---

## Tests

```bash
pnpm test         # unit tests in every workspace
pnpm test:e2e     # API end-to-end tests against TEST_DATABASE_URL (wiped each run)
pnpm test:ui      # browser tests (Playwright): F1, F2, failures, referrals, roles, form
pnpm lint         # ESLint + Prettier
pnpm typecheck    # TypeScript
```

GitHub Actions (`.github/workflows/ci.yml`) runs lint, types and unit tests, the API end-to-end
tests and the browser tests on every push to `main` and every pull request, each database suite
against its own Postgres.

| Area                                                | Where                                                                                                                             |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Decision rules (approve / refer / decline), outages | `packages/base/src/decisioning/decide.spec.ts`, `apps/api/test/decisioning.e2e-spec.ts`, `apps/api/test/applications.e2e-spec.ts` |
| Validation, out-of-limit amounts, idempotent submit | `apps/api/test/applications.e2e-spec.ts`                                                                                          |
| Role boundaries and unauthorized actions            | `apps/api/test/access.e2e-spec.ts` and each feature's e2e spec                                                                    |
| Authority limits, maker-checker                     | `apps/api/test/referral.e2e-spec.ts`, `apps/api/test/booking.e2e-spec.ts`                                                         |
| Duplicate booking, safe retry                       | `apps/api/test/booking.e2e-spec.ts`, `apps/api/src/adapters/simulated-booking.spec.ts`                                            |
| Exact money, schedule reconciliation                | `apps/api/src/adapters/repayment-schedule.spec.ts`, `apps/api/test/schedule.e2e-spec.ts`                                          |
| Audit coverage and hash chain                       | `apps/api/test/audit.e2e-spec.ts`, `apps/api/test/audit-coverage.e2e-spec.ts`                                                     |
| Every journey in the browser, as the seeded staff   | `apps/backoffice/e2e/` (Playwright)                                                                                               |

### Browser tests

`pnpm test:ui` drives the staff app in Chromium as the seeded users (36 tests): F1 and F2 end to
end; the decision record; the bureau outage, the core booking timeout and outage with their safe
retries, and the e-signature retry; every referral outcome (override reasons, counter-offer
limits, decline, return to the officer and a second round, decline recommendation); role
navigation, maker-checker and read-only compliance; the audit log of a journey with its chain
verified; and form validation. Add `--headed` or `--ui` to watch.

It starts its own API (port 3996) and backoffice (port 3901) against `whitebank_lending_test`,
which it resets and seeds first, so a running `pnpm dev` and its data are never touched. Install
Chromium once with `pnpm --filter @whitebank/backoffice exec playwright install chromium`, and
build first (`pnpm build`) if `pnpm dev` isn't running. A failed test keeps a screenshot, a video
and a trace in the HTML report (`pnpm --filter @whitebank/backoffice exec playwright show-report`).

---

## Deployment

The API runs on **Render** and the backoffice on **Vercel**. `.github/workflows/deploy.yml` runs
after CI passes on `main`: it deploys the API commit CI tested to Render, waits until it is live
and `/health` answers, then builds and deploys the backoffice to Vercel. Neither host deploys on
its own (`autoDeploy: false` in `render.yaml`, Git deploys off in `apps/backoffice/vercel.json`), so
an untested commit never goes out. You can also run it from the Actions tab.

**One-time setup**

1. **Render:** New › Blueprint, pick this repository. It creates the `whitebank-lending-api` web
   service and the `whitebank-lending-db` Postgres from `render.yaml` and generates `AUTH_SECRET`.
   Set the two values it asks for: `WEB_ORIGIN` (the Vercel URL) and `INTERNAL_PROXY_SECRET`
   (`openssl rand -hex 32`). In the service's settings, copy the **Deploy Hook** URL.
2. **Vercel:** add a project from this repository with **Root Directory** `apps/backoffice`, and set
   its environment variables for Production: `API_URL` (the Render URL),
   `INTERNAL_PROXY_SECRET` (the same value as on Render), `DEMO_LOGIN=on` and
   `DEMO_LOGIN_PASSWORD=12345678`. Create a token (Account Settings › Tokens), and read the org and
   project ids from the project's settings (or `vercel link`, then `.vercel/project.json`).
3. **GitHub** (Settings › Secrets and variables › Actions):

| Kind     | Name                     | Value                                                             |
| -------- | ------------------------ | ----------------------------------------------------------------- |
| Secret   | `RENDER_DEPLOY_HOOK_URL` | Render's deploy hook URL                                          |
| Secret   | `VERCEL_TOKEN`           | Vercel token                                                      |
| Secret   | `VERCEL_ORG_ID`          | Vercel team or user id                                            |
| Secret   | `VERCEL_PROJECT_ID`      | Vercel project id                                                 |
| Variable | `API_URL`                | The Render URL, e.g. `https://whitebank-lending-api.onrender.com` |
| Secret   | `RENDER_API_KEY`         | Optional: lets the workflow wait for "live"                       |
| Variable | `RENDER_SERVICE_ID`      | Optional, with the key: the `srv-…` id                            |

Until these exist, the Deploy workflow stops at its first step and names what is missing.

**Free-plan limits:** a free Render service sleeps after about 15 minutes without traffic, so the
first request after that takes up to a minute; the free Render Postgres expires after 30 days.
Simulator modes live in the API's memory, so they reset to Working when the service restarts.

---

## Configuration

All variables are documented in [`apps/api/.env.example`](apps/api/.env.example) and
[`apps/backoffice/.env.example`](apps/backoffice/.env.example). The ones you're most likely to
change:

| Variable                            | Purpose                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`, `TEST_DATABASE_URL` | App and e2e databases                                                       |
| `AUTH_SECRET`                       | JWT signing secret, at least 32 characters (required)                       |
| `INTERNAL_PROXY_SECRET`             | The same value in both apps, so the API trusts the forwarded client address |
| `SIMULATED_*_MODE`                  | Starting mode of each simulator                                             |
| `DEMO_LOGIN` (backoffice)           | `on`: account dropdown on `/login`. `off`: work email field                 |
| `SWAGGER_ENABLED`                   | Swagger UI at `/docs`. Local only, never in production                      |

---

## Repository layout

```
apps/
  api/          NestJS bootstrap, module wiring, simulated adapters, e2e tests
  backoffice/   Next.js staff app for every role
packages/
  core/         guards, decorators, problem details
  contracts/    port interfaces for external systems
  base/         feature modules and migrations
  ui/           shared shadcn/ui components and theme
openspec/
  specs/        current behaviour, one spec per capability (source of truth)
  changes/      every change: proposal, design, tasks, spec deltas (archive/ when done)
docs/
  adr/          architecture decisions
  ERD.md        data model
AGENTS.md       conventions for contributors and AI agents
```

---

## Documentation

| What                                                        | Where                                                                                    |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Behaviour, with scenarios                                   | [`openspec/specs/`](openspec/specs/)                                                     |
| Rounding rule and schedule reconciliation                   | [`openspec/specs/repayment-schedule/spec.md`](openspec/specs/repayment-schedule/spec.md) |
| Data model, constraints, idempotency keys                   | [`docs/ERD.md`](docs/ERD.md)                                                             |
| Architecture decisions                                      | [`docs/adr/`](docs/adr/)                                                                 |
| Conventions and workflow                                    | [`AGENTS.md`](AGENTS.md)                                                                 |
| Design notes, AI-assisted development evidence, limitations | Submitted with this repository                                                           |
