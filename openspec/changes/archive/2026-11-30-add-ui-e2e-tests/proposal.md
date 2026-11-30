# Proposal: add-ui-e2e-tests

## Why

The API's e2e tests prove the backend rules (mechanics 6b), but nothing repeatable proves that a
person can drive the required journeys through the browser: F1, F2 and the failure or retry case
that the video and Demo Day must show (mechanics Deliverable 1.i, 1.v and Deliverable 4). Today
the UI is checked only by hand, and those manual checks have already caught regressions late.
Browser tests that walk F1, F2 and the failure cases as the seeded staff turn each manual check
into a command that can run before every merge and before recording the video.

## What Changes

- Add **Playwright** browser tests to the backoffice, in `apps/backoffice/e2e/`, run with
  `pnpm test:ui` (headless), `pnpm test:ui --headed` or `pnpm test:ui --ui` (to watch).
- The suite runs on its **own stack**: the API on port 3996 and a production build of the
  backoffice on port 3901, both against `whitebank_lending_test`, reset and seeded before each
  run. It never uses the developer's dev servers (3000/3001), their `.next` folder or the
  `whitebank_lending` database.
- Journeys covered, each as the seeded staff through the UI:
  - **F1** (PRD F1): Maria is auto-approved and signed automatically, Marco requests booking,
    Lara books and disburses, and the case shows the loan account, the schedule and the history.
  - **F2** (PRD F2): Joel is referred with his reasons, Paolo recommends a ₱120,000 / 36-month
    counter-offer, Ben's actions are disabled above his ₱100,000 limit, Rina approves, and the loan
    is signed and booked on the counter-offer terms.
  - **Failure and retry** (mechanics 6a): a bureau outage refers instead of declining; a core
    booking timeout fails the booking, and the retry books it once with the same loan account; an
    e-signature outage leaves the case approved until Paolo's retry signs it.
  - **Automated outcomes** (mechanics 3): Rosa's sanctions knockout declines, an amount above
    the auto-approve limit refers, and a KYC timeout refers.
  - **Every referral path** (mechanics 4): information requested and received; who acts next
    for an approver and for operations; an approve recommendation with an override reason; the
    approver declining; the approver returning the case to the officer and the officer's second
    recommendation (round 2, which Ben's limit now covers); a decline recommendation confirmed by
    Rina while Ben is blocked by the requested amount; and the Approvals list.
  - **Decision record and overrides** (mechanics 3d, 4c): the Decision details tab shows the
    inputs, rule results, score lines and rule set version; an override offers only override
    reasons and refuses a missing one; a counter-offer above the product's range is refused; the
    recommender is offered no approval action.
  - **Audit trail** (mechanics 5d): Compliance › Audit log lists the F1 steps with who and when,
    and the chain is verified.
  - **Second failure mode:** a core booking outage fails the booking, the case is listed under
    Booking exceptions, and the retry books it once.
  - **Segregation of duties** (mechanics 1): the booking maker can't release their own booking; compliance sees cases read-only;
    each role sees only its navigation; a role without access gets the no-access page.
  - **Validation and persistence** (mechanics 2b and 2c): out-of-limit and incomplete applications
    show field errors; amounts and tenors drop letters; status survives a refresh.
- On failure, the run keeps a screenshot, a video and a Playwright trace.
- Add `distDir` from an environment variable to the backoffice Next.js config, so the test build
  writes to `.next-e2e` and never touches the dev server's `.next`.

## Capabilities

### New Capabilities

- `browser-tests`: the repeatable browser test suite for the staff app: where and how it runs,
  its isolation from development data, the journeys it must cover and the evidence it keeps.

### Modified Capabilities

None. The suite tests behaviour already specified in `loan-applications`, `referral-review`,
`repayment-schedule`, `staff-identity`, `backoffice-navigation`, `audit-log` and `loan-products`. It changes none of it.

## Impact

- **apps/backoffice:** new `e2e/` folder (config, fixtures, helpers, specs), the `test:ui` script,
  the `@playwright/test` and `eslint-plugin-playwright` dev dependencies, `next.config.ts` (`distDir` from `NEXT_DIST_DIR`), and the
  Vitest and ESLint config so the unit runner ignores `e2e/`. `.gitignore` gains `.next-e2e/`,
  `test-results/` and `playwright-report/`.
- **Root:** a `test:ui` script and Turborepo task.
- **apps/api:** unchanged. The suite starts the built API (`dist/main.js`) with test-only env.
- **Docs:** AGENTS.md (commands, "Where to edit", the rule that the suite never touches the dev
  stack) and the README's Tests section.
- **Dependencies:** `@playwright/test` and `eslint-plugin-playwright` (dev only), and Chromium,
  downloaded once by
  `pnpm exec playwright install chromium`.

## Out of scope

- CI (GitHub Actions). The suite is built to run there later, but no workflow is added now.
- Browsers other than Chromium, mobile viewports and visual-regression screenshots.
- Re-testing in the browser every rule the API e2e suite already covers (each 403 and 409). The
  browser suite covers the journeys and the rules a user sees.
- Exact scores and dates: the browser stack uses the real clock, so tests assert outcomes, reason
  codes and money, not scores that depend on the date.
