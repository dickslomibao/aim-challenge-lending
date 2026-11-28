## Context
Decisioning configuration is seeded, versioned data; staff only read it. The simulators are the
second and third simulated services after the core catalogue, and follow its pattern.

## Decisions
- **Read-only screen, three tabs** so the page does not scroll far, in the order a decision
  runs: Policy rules (knockouts and referral rules in one table, typed by a red or amber badge,
  with the product limit and outage referrals), Scoring model (factor points, a band bar from 450 to 820,
  grades) and Reason codes (staff and borrower wording). The page shows configuration only; applicant examples belong in documentation (the
  Decisioning ERD artifact) and each case's own decision record. One version badge, because decision records point at the rule set.
- **A visible scorecard instead of an AI model.** In the prototype the score comes from an AI
  model (pipeline: data, policy rules, AI score, bands) whose points are hidden in its code
  (`scoreOf`). The mechanics need no ML model and ask for decisions that can be explained, so the
  simple scorecard is shown as the "Scoring model" tab and versioned with the rule set.
- **The prototype as structure, not as values.** Its decision logic has gaps: reason codes are
  never stored on decisions, a score decline has no code, three triggers have no logic, KYC is
  hard-coded to pass, only a bureau outage is handled, and its F1/F2 rule results were typed in.
  We keep its structure (knockouts, scorecard, bands, referral rules, one versioned rule set,
  outage to manual review) and fill those gaps: every outcome carries codes, only rules with logic
  exist, and the seeded applicants' results come from running the rules.
- **Simulated services page.** A banner says these are simulations, not live integrations
  (engineering standard 8). Each card lists what the service returns for the seeded applicants
  and a segmented switch: Working, Outage, Timeout. In this UI step the switch changes local
  state and a note says it is not connected yet; the API step stores the mode server-side so the
  failure case can be shown with one click instead of an environment variable and a restart.
- **Same data seam as the other screens.** `types.ts`, `mock-data.ts`, `data.ts`, query keys and
  options; the page prefetches into TanStack Query and the view reads it (ADR-002 R1, R2), so
  the API step swaps the loaders only.
- **Navigation.** Two new Configuration items, Decisioning and Simulated services.
- **UI first, by design.** The UI tasks come first on demo data so the layout can be agreed;
  the API tasks then follow contracts first (ports, then tables, then endpoints), as
  `openspec/config.yaml` asks. Until the API step the pages have no permission check; the spec
  describes the end state (pages and endpoints check `decisioning.view` and `simulators.manage`).
- **Permissions as keys.** `decisioning.view` (area decisioning, level view) and
  `simulators.manage` (area simulators, level manage), both granted to the tenant administrator;
  the guard checks keys, never role names (ADR-003 R4).
- **Mode registry.** A small in-memory registry in `apps/api` holds each simulator's mode,
  seeded from its environment variable at start; the switch endpoint updates it. It is
  per-process and resets on restart, which is acceptable for a demo of simulated services.
- **Money.** The auto-approve limit is a decimal string end to end (ADR-003 R5) and lives on
  the product version, as in the prototype, so each product can differ.
- **Where things live (API step).** Ports for the bureau, KYC/AML and core customer profile, and
  the `SimulatorControl` port with its token, in `packages/contracts`; the simulators and the mode
  registry in `apps/api/src/adapters/` (ADR-001 R4); the decisioning module and
  the simulated-services endpoints in `packages/base`, reaching the registry through a port token
  so `base` never imports from `apps/api`. The switch is `PATCH`, which the `/api` proxy already
  forwards with its same-origin check. Seeded applicants' external data lives in the simulators;
  persisted applicants come with the F1 change.

## Risks
- Demo values may differ from the seed; the API step replaces the loaders and adds permission
  checks (the pages show to every signed-in user until then).
