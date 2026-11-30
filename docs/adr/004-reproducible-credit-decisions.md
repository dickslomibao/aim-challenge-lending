# ADR-004: Reproducible credit decisions

Status: Accepted (2026-11-30). Records the decisions implemented in `add-decisioning-config` and
`add-loan-application` (2026-11-28 and 29).

## Context
Credit Risk needs every decision to be consistent, explainable and reproducible (mechanics 3,
Engineering Standard 3). The decision reads three simulated sources (credit bureau, KYC and AML,
core customer profile), and any of them can fail or time out. The PRD's AI credit model is out
of scope for this release (PRD 7.3). A wrong automatic decline harms a borrower. A wrong automatic
approval exposes the bank.

## Decision
- R1: The decision is a pure function, `decide(inputs, ruleSet)` in
  `packages/base/src/decisioning/decide.ts`, with no I/O and no clock. Everything it reads is
  passed in.
- R2: Rules and scorecard live in the database as a numbered **rule set** (`rule_sets`,
  `policy_rules`, `scorecard_factors`, `score_bands`, `risk_grades`). Its status is draft,
  published or superseded, and at most one is published per bank (partial unique index). A
  published version is never edited: a change is a new version. The code holds only the rule
  *kinds*, and a new kind needs code.
- R3: Evaluation order is fixed. First the knockouts, in run order (any failure declines). Then,
  if a source was unavailable, the case is referred with no score. Then the score and band (below
  the refer band declines, and the refer band adds `REF_GREY_ZONE`). Then the referral rules, each
  failure adding its code. No knockouts run after a score.
- R4: An unavailable source never decides a case. Each call has a deadline
  (`DECISION_SERVICE_TIMEOUT_MS`). Knockouts whose data arrived still apply. Otherwise the case is
  `referred` with `REF_BUREAU_UNAVAILABLE`, `REF_KYC_UNAVAILABLE` or `REF_CORE_UNAVAILABLE`.
- R5: The decision is stored in the same transaction as the application, in `decisions` (one per
  application). It holds the full input snapshot (`inputs` jsonb: application values, age on the
  application date, each source's response, derived values such as debt-to-income), the rule set
  id and version, each rule's result, the score lines, score, grade, band, outcome, reason codes
  and the unavailable sources.
- R6: Every decline and referral carries reason codes from one catalogue
  (`reason-codes.ts`), with staff wording and borrower wording. Borrower wording never shows the
  score.
- R7: A transparent additive scorecard (base points plus factor points, clamped to a range) stands
  in for the AI model. Its points are part of the rule set version.

## Alternatives considered
- **Rules in code (constants or if/else).** Simplest, but a threshold change needs a deploy, and
  an old decision can't be traced to the exact rules that produced it without reading git history.
- **An external rules engine (e.g. a DMN or Drools-style service).** Business users could edit
  rules, but it adds a service, a language and a deployment for seven rules, and still needs R5
  for reproducibility.
- **Storing only the outcome and reason codes.** Smaller rows, but the decision can't be replayed
  or explained once source data changes, which fails Standard 3.
- **Declining when a source is down.** Simpler and safe for the bank, but declines good borrowers
  because of WhiteBank's own outage. Referring keeps a human in the loop.

## Consequences
Easier: replaying a stored decision is a unit test (`decide(stored.inputs, ruleSetVersion)` gives
the same result; covered in `apps/api/test/applications.e2e-spec.ts` › reproducible decisions).
Each rule is testable without a database, and the decision panel can show every line of the
calculation. Harder: a new rule *kind* needs code plus a migration or seed. The `inputs` snapshot
duplicates source data per application. There's no maker-checker editor for rule sets in this
release: v1 is seeded and shown read-only.

## Revisit when
- Credit Risk needs to change rules without a release: build a draft → review → publish editor
  with maker-checker on top of R2.
- A real AI or ML score replaces the scorecard: keep R1–R5, store the model version and its
  explanation in the decision record, and decide whether a model outage refers (R4) or falls back
  to the scorecard.
- Input snapshots grow large or hold data with retention limits: move them to versioned storage
  with a retention policy.
