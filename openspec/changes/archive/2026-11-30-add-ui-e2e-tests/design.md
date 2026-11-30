# Design: add-ui-e2e-tests

## Context

See proposal.md for why. Constraints that shape how:

- The developer keeps `pnpm dev` running (API :3000, backoffice :3001, DB `whitebank_lending`).
  Rules already followed in this repo: never start a second backoffice **dev** server, never
  delete `.next` or run `next build` into it while dev runs, never touch `whitebank_lending`, and
  stop test processes by PID (never `pkill -f dist/main`, which would also kill the dev API).
- The API's e2e suite (Jest) uses `whitebank_lending_test` and drops its schema on every run.
- The API's dev watcher keeps `apps/api/dist` current, and earlier manual checks started a second
  API from it: `PORT=3996 DATABASE_URL=…_test node dist/main.js`.
- Simulator modes live in the API process's memory and are switched with
  `PATCH /simulated-services/:key` (`simulators.manage`, Leo).
- The real API uses the system clock (the e2e Jest suite injects `fixedClock`), so scores that
  depend on "years as a customer" can change with the date.
- Vitest's default include pattern (`**/*.{test,spec}.ts`) would pick up Playwright files.

## Goals / Non-Goals

**Goals:** a deterministic, serial suite that can run beside a live dev stack; one helper layer so
specs read like the journey (`signInAs('paolo')`, `submitApplication(…)`, `switchSimulator(…)`);
evidence on failure.

**Non-Goals:** parallel workers, cross-browser runs, CI wiring, API-level assertions already
covered by Jest (each 403/409 code).

## Decisions

### D1. Playwright, Chromium only
Playwright is the standard for Next.js e2e tests, has a UI mode and trace viewer to watch and debug
runs, and keeps screenshot, video and trace per test. *Alternatives:* Cypress (heavier, runs inside
the browser, weaker multi-user flows); Claude in Chrome (exploratory only, nothing repeatable).

### D2. Its own stack on 3996/3901, started by Playwright's `webServer`
- **API:** `node dist/main.js` in `apps/api` with `PORT=3996`,
  `DATABASE_URL=…/whitebank_lending_test`, `WEB_ORIGIN=http://localhost:3901`, every
  `SIMULATED_*_MODE=ok`, short service timeouts (`DECISION_SERVICE_TIMEOUT_MS`, `CORE_TIMEOUT_MS`,
  `ESIGN_TIMEOUT_MS` = 1500) so timeout cases are quick, generous login rate limits, and an
  `AUTH_SECRET` generated fresh for each run (32 random bytes, hex) in the Playwright config, so
  the test API never reuses the developer's secret from `apps/api/.env` and its tokens are
  worthless outside the run (ADR-003 R3).
- **Backoffice:** `next build` then `next start -p 3901` with `NEXT_DIST_DIR=.next-e2e` and
  `API_URL=http://localhost:3996`. A production build is not a dev server and writes only to
  `.next-e2e`, so the dev server's `.next` is never touched. Process env overrides `.env.local`.
- `reuseExistingServer: false`, plus a pre-flight check that 3996 and 3901 are free, so the suite
  can never silently test someone else's server.
- *Alternatives:* reuse the dev servers (would write to the developer's data, and the scenario
  data would collide); a second `next dev` (forbidden here, and it shares `.next`); Docker Compose
  (heavier than needed before the deadline).

### D3. Reset the database in a pre-step, not in `globalSetup`
`pnpm test:ui` runs `e2e/reset-db.ts` first: refuse unless the database name ends in `_test`, drop
and recreate the `public` schema, then run the API's migrations and seed against it. Only then
does `playwright test` start the servers. The API therefore boots on a clean, seeded database (its
simulated-core restore finds no bookings). *Alternative:* Playwright `globalSetup`, but its order
relative to `webServer` would put the reset under a running API.

### D4. Sign in once per role, reuse the session
A setup project signs in through `/login` once for each seeded user (Paolo, Ben, Rina, Marco, Lara,
Leo, Diane) and saves the browser state to `e2e/.auth/<user>.json`. Journeys that hand a case from
one role to another open a fresh browser context per role from those files. One login per role
stays far below the sign-in rate limits. The login form itself is still exercised by the setup
project.

### D5. Serial, one worker, every test owns its data
Simulator modes are global to the API process, so tests run with `workers: 1` and
`fullyParallel: false`. Each test creates its own application (same seeded applicants, new case),
finds it by the reference the page shows, and never depends on another test's case. A fixture
switches every simulator back to `ok` through the API as Leo after each test, even when it fails.

### D6. Simulators switched through the UI in the scenario, reset through the API
The failure scenarios switch a service on Configuration › Simulated services as Leo, as a viewer
of the video would. The after-each reset calls `PATCH /simulated-services/:key` directly, because
it is clean-up rather than behaviour under test.

### D7. Assert what a user sees, not dates and scores
Locators use roles and visible text from `messages/en.json` (buttons, headings, status badges), not
CSS classes. Assertions cover status, reason codes, money and account numbers, never scores or due
dates, which change with the real clock.

### D8. Keep Playwright out of the unit runner and the app bundle
Specs live in `apps/backoffice/e2e/*.spec.ts`. Vitest's config excludes `e2e/**`. The e2e folder
has its own `tsconfig.json`, and ESLint covers it with the Playwright rules. Outputs go to
`apps/backoffice/test-results/` and `playwright-report/`, which are gitignored with `.next-e2e/` and
`e2e/.auth/`. Next.js itself adds `.next-e2e/types/**` and `.next-e2e/dev/types/**` to the app's
`tsconfig.json` `include` on every `.next-e2e` build (as it does for `.next`); those two lines are
kept rather than fought. The stack's own guards (wrong database, busy port) are tested with Node's
test runner in `e2e/guards.test.ts`, which `pnpm test:ui` runs before the reset.

## Risks / Trade-offs

- [Risk] `dist/main.js` is stale or missing when the dev watcher isn't running → the pre-step
  checks that `apps/api/dist/main.js` exists and tells the user to run
  `pnpm --filter @whitebank/api build` (or `pnpm dev`) first.
- [Risk] Running the Jest e2e suite and the browser suite at the same time on
  `whitebank_lending_test` would corrupt both → documented in AGENTS.md: run them one after the
  other.
- [Risk] `next build` adds roughly a minute to each run → acceptable for a pre-merge and
  pre-recording check. `--headed` and `--ui` reuse the same build.
- [Risk] Text locators break when copy changes → locators read the same `messages/en.json` keys the
  UI uses where practical, and a failing locator fails loudly with a trace.
- [Trade-off] Serial runs are slower than parallel ones, but simulator modes are global state, and
  determinism matters more than a few seconds.

## Migration Plan

Additive only. Rollback is deleting `apps/backoffice/e2e/`, the scripts and the dependency. The
`distDir` fallback stays `.next`, so the dev server and a normal build are unaffected.
