# Tasks

## 1. Test stack and tooling

- [x] 1.1 Add `@playwright/test` to `apps/backoffice` devDependencies and install Chromium (`pnpm exec playwright install chromium`); verify `pnpm --filter @whitebank/backoffice exec playwright --version` prints a version
- [x] 1.2 Read `distDir` from `NEXT_DIST_DIR` (default `.next`) in `apps/backoffice/next.config.ts`; verify the dev server on :3001 still serves from `.next` and that `NEXT_DIST_DIR=.next-e2e next build` writes only to `.next-e2e`
- [x] 1.3 Add `e2e/reset-db.ts`: refuse a database name not ending in `_test` (naming it), check `apps/api/dist/main.js` exists, drop and recreate the `public` schema, then run the API migrations and seed against it; verify with a run against `whitebank_lending_test` and a refused run against `whitebank_lending` (scenario "Wrong database refused", automated in `e2e/guards.test.ts`)
- [x] 1.4 Add `apps/backoffice/playwright.config.ts`: Chromium, `workers: 1`, `fullyParallel: false`, base URL `http://localhost:3901`, screenshot, video and trace kept on failure, and `webServer` entries for the API (`node dist/main.js` on 3996 with the test env from design D2, including an `AUTH_SECRET` generated per run) and the backoffice (`next build` and `next start -p 3901` with `NEXT_DIST_DIR=.next-e2e`, `API_URL=http://localhost:3996`), `reuseExistingServer: false`
- [x] 1.5 Add a pre-flight port check (3996, 3901) that stops with a message naming the busy port (scenario "Port already taken", automated in `e2e/guards.test.ts`, run by `pnpm test:ui` before the reset); verify by occupying 3996 and running the suite
- [x] 1.6 Add the `test:ui` scripts (backoffice: reset, then `playwright test`; root: `pnpm --filter @whitebank/backoffice test:ui`) and a Turborepo `test:ui` task without caching; verify `pnpm test:ui --headed` opens a browser (scenario "Watching a run")
- [x] 1.7 Exclude `e2e/**` from Vitest, give `e2e/` its own `tsconfig.json`, lint it with the Playwright ESLint rules, and gitignore `.next-e2e/`, `test-results/`, `playwright-report/` and `e2e/.auth/`; verify `pnpm --filter @whitebank/backoffice test` still runs only the unit tests and `pnpm lint` passes

## 2. Helpers and fixtures

- [x] 2.1 Add the setup project that signs in through `/login` as Paolo, Ben, Rina, Marco, Lara, Leo and Diane and saves `e2e/.auth/<user>.json`; verify each file exists after a run and the sign-in page is exercised
- [x] 2.2 Add fixtures: `pageAs(user)` (a context from the saved session), `submitApplication(page, {applicant, amount, tenor, income})` returning the case reference, `openCase(page, reference)`, and `switchSimulator(page, service, mode)` through Configuration › Simulated services
- [x] 2.3 Add the after-each reset that sets every simulator to `ok` through `PATCH /simulated-services/:key` as Leo, even when the test failed; verify by failing a test on purpose after switching a service and checking the next test sees Working

## 3. Journey specs

- [x] 3.1 `e2e/f1-auto-approve.spec.ts`: scenario "Maria auto-approved and booked" (Approved then Signed, Marco's request, Lara's release, Disbursed with account and reference, 24 reconciled instalments, history entries)
- [x] 3.2 `e2e/f2-referral.spec.ts`: scenarios "Joel referred, counter-offered and booked" and "Approver above their limit" (Ben's disabled actions and limit message)
- [x] 3.3 `e2e/failures.spec.ts`: scenarios "Bureau outage refers", "Core booking timeout, then a safe retry" (Disbursed after the retry, one booking in the history, one 24-instalment schedule) and "E-signature outage, then a retry"
- [x] 3.4 `e2e/decision-outcomes.spec.ts`: scenarios "Knockout decline", "Amount above the auto-approve limit" and "KYC timeout refers"
- [x] 3.5 `e2e/referral-outcomes.spec.ts`: scenarios "Information requested and received", "Who acts next on a referred case", "Approve recommendation with an override reason", "Approver declines a recommendation", "Returned to the officer, then a second recommendation", "Decline recommendation confirmed" and "Approvals list"
- [x] 3.6 `e2e/roles.spec.ts`: scenarios "Maker cannot check their own booking", "Navigation by role" (expected groups and links per seeded role exactly as `openspec/specs/backoffice-navigation/spec.md` gives them, e.g. Paolo: Operations and Configuration › Products) and "No access page"
- [x] 3.7 `e2e/application-form.spec.ts`: scenarios "Out-of-limit and incomplete application", "Letters never reach a number field" and "Status survives a refresh"
- [x] 3.8 Verify scenario "A failing test leaves evidence": temporarily expect text that never appears, run, confirm the report holds a screenshot, video and trace, then revert

## 4. Isolation check and docs

- [x] 4.1 Verify scenario "Dev stack untouched": with `pnpm dev` running, record row counts in `whitebank_lending` and the modified time of `apps/backoffice/.next`, run `pnpm test:ui`, and confirm both are unchanged and :3000/:3001 still respond
- [x] 4.2 Run the full suite three times in a row; all tests pass every time (no flakes)
- [x] 4.3 Update AGENTS.md: the `test:ui` command, "Where to edit" row for `apps/backoffice/e2e/`, and the rules (own stack on 3996/3901, never with the Jest e2e suite at the same time, `dist` must be built); update the README's Tests section

## 5. Added scenarios (decision record, overrides, audit trail, compliance, core outage)

- [x] 5.1 `e2e/f2-referral.spec.ts` (or a new `decision-record.spec.ts`): scenario "Decision details show the record" (inputs, rule results, score lines, "Rule set v1")
- [x] 5.2 `e2e/referral-outcomes.spec.ts`: scenarios "An override needs a reason", "Counter-offer outside the product limits" and "Recommender sees who decides next"
- [x] 5.3 `e2e/failures.spec.ts`: scenario "Core booking outage, then a retry from Booking exceptions"
- [x] 5.4 `e2e/roles.spec.ts`: scenario "Compliance is read-only"
- [x] 5.5 `e2e/audit-trail.spec.ts`: scenario "Audit log shows the F1 journey" (rows for the reference with actors and times, chain verified)
- [x] 5.6 Run the full suite three times in a row with all tests passing, keep lint and types clean, and update the README's browser test summary

## Workflow follow-up

- /spec-review, manual check of a headed run, /code-review, archive (sync `browser-tests` into `openspec/specs/`), squash-merge
