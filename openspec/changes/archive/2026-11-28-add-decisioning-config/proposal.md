## Why
F1 and F2 need an automated decision that is deterministic, explainable and reproducible
(challenge mechanics 3a–3d): knockout rules before any score, a score that maps to auto-approve,
refer or decline, readable reason codes, and a decision record that names the rule and scorecard
versions it used. The decision reads simulated bureau and KYC/AML data, each simulator behind its
own interface with a way to trigger failures (engineering standard 9), and a bureau outage must
route the case to manual review instead of declining it (mechanics 6a). This change provides the
configuration and simulators the decision will read; running the decision is the F1 change.
Artifact "What F1 and F2 need", items 04–06.

## What Changes
- **Configuration › Decisioning (read-only)**: rule set v1 in run order: knockout rules, how the
  score is built (base and factor points), bands, grades, referral rules, and reason codes with
  staff and borrower wording. Worked examples for the seeded applicants are kept in the
  Decisioning ERD artifact, not on the page. Adding or editing rules is deferred.
- **Configuration › Simulated services**: one card per simulated service (credit bureau, KYC and
  AML, core banking customer profile, core banking catalogue) with what it returns for the seeded applicants and a mode switch
  (working, outage, timeout), clearly marked as simulated.
- This step builds both screens on demo data, so the layout can be agreed before the API; the
  switches change local state only and say so.
- Then, in this change: bureau, KYC/AML and core customer ports with simulators (working,
  outage, timeout) holding the seeded applicants' data; versioned rule set tables (rules,
  scorecard factors, bands, grades) and reason codes with an idempotent seed; an auto-approve
  limit on the product version (PL ₱300,000);
  `GET /decisioning/config` behind a new `decisioning.view` permission; `GET /simulated-services`
  and `PATCH /simulated-services/:key` behind a new `simulators.manage` permission (both
  granted to the tenant administrator); the pages read and switch through the API. Each
  simulator, including the existing core catalogue, starts in the mode from its environment
  variable and can then be switched at runtime.

Modules: `packages/contracts` (bureau and KYC/AML ports), `packages/base` (decisioning module,
migration, seed, permissions, applicants), `apps/api` (simulators, mode registry, wiring, e2e
tests), `apps/backoffice` (routes, `features/decisioning`, `features/simulated-services`,
navigation, messages, permission list), `packages/ui` (shadcn toggle group).

## Capabilities
### New Capabilities
- `decisioning-config`: viewing the bank's decision rules and score bands, and the simulated
  services the decision reads, with failure switches.

### Modified Capabilities
- `loan-products`: each product version gains an auto-approve limit, shown on the detail page
  and returned by the API (new requirement in this change's delta).
- The core catalogue simulator gains a runtime switch, but its `loan-products` requirement
("can be switched to an outage or a timeout") is unchanged and `SIMULATED_CORE_MODE` still sets
its starting mode.

## Out of scope
- Running the decision and the decision record (F1 change `add-loan-application` /
  `add-credit-decision`).
- Editing rules or bands, versioning with maker-checker (LND-DEC-*, PC-005), a test harness.
- A production scoring model: the scorecard is simple and synthetic (mechanics: no production
  ML model needed).

## Assumptions (the PRD gives no values; structure follows the prototype's decision logic)
- **One rule set version** holds the rules, scorecard, bands and grades, as in the prototype
  (rule set v4 there, v1 here); each decision records it.
- **Knockouts** (decline, no score): age 21–65; no sanctions or AML hit; no default in the last
  12 months.
- **Score**: the prototype's simple scorecard: 560 base; +11 per year as a customer (up to 8);
  bureau file full +45, thin +5, none −10; debt-to-income below 25% +45, below 35% +25, below
  45% 0, otherwise −35; regular salary inflows +30; a recent missed payment −40; kept between 450
  and 820. Inputs come from the simulated bureau and core banking customer profile. Computed from
  the seeded data, Maria scores 746 and Joel 610; the PRD's 742 and 612 were typed into the
  prototype by hand and no combination of its points gives 742. Outcomes and grades match.
- **Bands**: 700 and above auto-approve, 600–699 refer, below 600 decline (`SC_LOW_SCORE`).
- **Grades** (the prototype's): A 740+, B 700–739, C 600–699, D 560–599, E below 560.
- **Referral rules**: debt-to-income above 40%; thin bureau file; amount above the product's
  auto-approve limit; identity not verified. Bureau, KYC or core customer profile unavailable refers to manual
  review.
- **Debt-to-income** = (existing monthly debts + this loan's monthly payment) ÷ monthly income,
  using declared income until it is verified. The payment uses the product's highest rate
  (grade E), because the actual rate depends on the grade, which depends on the score.
- **Auto-approve limit per product** (prototype: PL ₱300,000), stored on the product version.
- **Reason codes** carry staff and borrower wording (the prototype's two columns).
- Not copied from the prototype: triggers without logic (fraud, related party, model
  confidence), income mismatch (F3), rule on/off flags, kill switch, shadow mode, test harness,
  editing with maker-checker (flow F8).
