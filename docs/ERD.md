# Data model: users, roles, permissions, products and decisioning

Roles and permissions are **data**. The API checks permission keys
(`@RequirePermission('users.manage')`), never role names. The five roles are seeded templates;
a role editor (adding, renaming, merging roles, PRD LND-PLT-001) can come later without a new
model. Source of truth: the migrations in `packages/base/src/migrations/` and the entities in
`packages/base/src/access/entities.ts`. Update this file in the same PR when they change.

## Diagram

```mermaid
erDiagram
  TENANTS ||--o{ USERS : "employs"
  TENANTS ||--o{ ROLES : "defines"
  TENANTS ||--o{ AUTHORITY_LIMITS : "scopes"
  USERS ||--|| USER_ROLES : "holds (MVP: exactly one)"
  ROLES ||--o{ USER_ROLES : "assigned via"
  ROLES ||--o{ ROLE_PERMISSIONS : "grants"
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "granted via"
  USERS ||--o{ AUTHORITY_LIMITS : "has (history)"

  TENANTS {
    uuid id PK
    text name
    char3 currency "PHP"
    text locale "en"
    text timezone "Asia/Manila"
    timestamptz created_at
  }
  USERS {
    uuid id PK
    uuid tenant_id FK
    text full_name
    citext email "unique per tenant"
    text password_hash "scrypt, never returned"
    text status "active | inactive"
    timestamptz last_sign_in_at
    timestamptz created_at
    timestamptz updated_at
  }
  ROLES {
    uuid id PK
    uuid tenant_id FK
    text key "unique per tenant, e.g. tenantAdmin"
    text name
    text description
    boolean is_template "true for seeded roles"
    timestamptz created_at
    timestamptz updated_at
  }
  PERMISSIONS {
    text key PK "e.g. users.manage"
    text title "shown on role cards"
    text area "applications | booking | access | reports"
    text level "view | manage"
    text description
  }
  ROLE_PERMISSIONS {
    uuid role_id PK, FK
    text permission_key PK, FK
  }
  USER_ROLES {
    uuid user_id PK, FK "unique: one role per user"
    uuid role_id PK, FK
    uuid assigned_by FK "null for seed"
    timestamptz assigned_at
  }
  AUTHORITY_LIMITS {
    uuid id PK
    uuid tenant_id FK
    uuid user_id FK
    numeric max_amount "15,2, > 0"
    char3 currency "PHP"
    timestamptz effective_from
    timestamptz effective_to "null = current"
    uuid created_by FK
  }
```

## Tables

| Table | Purpose | Rules (enforced) |
|---|---|---|
| `tenants` | The bank. One row in the MVP. | Every other table carries `tenant_id`, so Phase 2 multi-tenancy needs no key migration. |
| `users` | Staff who sign in. | `UNIQUE (tenant_id, email)`, case-insensitive (`citext`). `status` is `active` or `inactive`; users are deactivated, never deleted. `password_hash` is scrypt with a per-user salt (`access/password.ts`) and is never selected into responses. |
| `roles` | Named bundles of permissions. | `UNIQUE (tenant_id, key)`. Five seeded templates (`is_template = true`). |
| `permissions` | Catalog of actions the API can check. | Defined in code (`access/catalog.ts`) and seeded. Tenants combine keys into roles; they cannot invent keys. `<area>.view` is read only, anything else changes data. |
| `role_permissions` | Which role may do which action. | The only place access is decided. `ON DELETE CASCADE` from roles. |
| `user_roles` | Who holds which role. | `UNIQUE (user_id)`: one role per user in the MVP. Drop that constraint to allow several. |
| `authority_limits` | How much an approver may approve. | At most one current row per user (partial unique index `WHERE effective_to IS NULL`). Changing a limit closes the current row and opens a new one, so decisions can point at the exact limit used. Amounts are `numeric(15,2)` in the DB and decimal strings in JSON (ADR-003 R5). |

## Seeded data

Seed: `packages/base/src/access/seed.ts` (`pnpm --filter @whitebank/api db:seed`, idempotent).
Every seeded user's password is `DEFAULT_USER_PASSWORD` (`12345678` in the demo), stored as a hash.

### Roles and permissions

| Permission key | Level | Title | Loan officer | Approver | Loan operations | Ops supervisor | Tenant admin | Compliance |
|---|---|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `application.create` | manage | Create applications | ✓ | | | | | |
| `application.view` | view | View applications | ✓ | ✓ | ✓ | ✓ | | ✓ |
| `referral.review` | manage | Review referred cases | ✓ | ✓ | | | | |
| `terms.recommend` | manage | Recommend amount and terms | ✓ | | | | | |
| `application.approve` | manage | Approve within their limit | | ✓ | | | | |
| `booking.create` | manage | Book loans in core | | | ✓ | | | |
| `booking.check` | manage | Check bookings | | | | ✓ | | |
| `users.view` | view | View users | | | | | ✓ | ✓ |
| `users.manage` | manage | Manage users | | | | | ✓ | |
| `roles.view` | view | View roles | | | | | ✓ | ✓ |
| `roles.manage` | manage | Manage roles (role editor, later) | | | | | ✓ | |
| `permissions.view` | view | View permissions | | | | | ✓ | ✓ |
| `products.view` | view | View products | ✓ | | | | ✓ | ✓ |
| `decisioning.view` | view | View decisioning | | | | | ✓ | ✓ |
| `simulators.manage` | manage | Switch simulated services | | | | | ✓ | |
| `reports.view` | view | View reports | | ✓ | | | ✓ | ✓ |
| `audit.view` | view | View audit log | | | | | ✓ | ✓ |

Role keys: `loanOfficer`, `approver`, `opsMaker`, `opsChecker`, `tenantAdmin`, `complianceAuditor`
(Compliance / audit: view permissions only, plus the audit log).

### Users

| User | Email | Role | Authority limit | Used in |
|---|---|---|--:|---|
| Paolo Tan | paolo.tan@whitebank.test | loanOfficer | – | F2: reviews Joel Reyes, recommends ₱120,000 / 36 mo |
| Ben Ocampo | ben.ocampo@whitebank.test | approver | ₱100,000 | Limit breach: cannot approve ₱120,000 |
| Rina Aquino | rina.aquino@whitebank.test | approver | ₱1,000,000 | F2: approves within authority |
| Marco Bautista | marco.bautista@whitebank.test | opsMaker | – | F1, F2: books (maker) |
| Lara Gomez | lara.gomez@whitebank.test | opsChecker | – | F1, F2: checks booking (checker) |
| Leo Santiago | leo.santiago@whitebank.test | tenantAdmin | – | Users and roles screen |
| Diane Yu | diane.yu@whitebank.test | complianceAuditor | – | Compliance › Audit log (read-only everywhere) |

Fixed IDs (stable for tests and links): tenant `00000000-0000-4000-8000-000000000001`;
users `10000000-0000-4000-8000-00000000000{1..7}` in the order Paolo, Ben, Rina, Marco, Lara, Leo,
Diane; roles `20000000-0000-4000-8000-00000000000{1..6}` in the order loanOfficer, approver,
opsMaker, opsChecker, tenantAdmin, complianceAuditor.

### Example: limit history

| user | max_amount | effective_from | effective_to |
|---|--:|---|---|
| Rina Aquino | 1000000.00 | 2026-11-28 08:00 | 2026-11-28 08:30 (closed) |
| Rina Aquino | 1500000.00 | 2026-11-28 08:30 | null (current) |

Raising Rina's limit closes the old row instead of overwriting it. The users list shows only the
current row.

## Products

Source of truth: `packages/base/src/migrations/1764400000000-create-products.ts` and
`packages/base/src/products/entities.ts`. Core products are not a table: they come from the core
banking product catalogue through the `CoreProductCatalog` port (`packages/contracts`, simulated
in `apps/api/src/adapters`); lending stores only the core code (PRD principle P2).

```mermaid
erDiagram
  TENANTS ||--o{ PRODUCTS : "offers"
  PRODUCTS ||--o{ PRODUCT_VERSIONS : "has versions"
  PRODUCT_VERSIONS ||--o{ PRODUCT_RATES : "prices by grade"
  USERS ||--o{ PRODUCT_VERSIONS : "publishes"

  PRODUCTS {
    uuid id PK
    uuid tenant_id FK
    text code "unique per tenant, e.g. PL"
    text name
    text core_product_code "e.g. CORE-PL-01"
    timestamptz created_at
  }
  PRODUCT_VERSIONS {
    uuid id PK
    uuid product_id FK
    int version "unique per product"
    text status "draft | published | superseded"
    numeric min_amount "15,2"
    numeric max_amount "15,2"
    int min_tenor_months
    int max_tenor_months
    text_array channels
    boolean secured "false in the MVP"
    numeric auto_approve_max_amount "15,2, above it auto-approve is referred"
    timestamptz effective_from
    uuid published_by FK
  }
  PRODUCT_RATES {
    uuid product_version_id PK, FK
    char risk_grade PK "A to E"
    numeric monthly_add_on_rate "5,2 percent per month"
  }
```

| Table | Purpose | Rules (enforced) |
|---|---|---|
| `products` | A product's identity. | `UNIQUE (tenant_id, code)`; code is 2 to 6 capital letters. |
| `product_versions` | The terms; a change creates a new row, so applications can point at the exact terms they were checked against (LND-PC-005, PC-006). | `UNIQUE (product_id, version)`; `min_amount <= max_amount`; `min_tenor_months <= max_tenor_months`; at least one channel; at most one `published` row per product (partial unique index `product_versions_one_published`). |
| `product_rates` | Monthly add-on interest rate per risk grade (LND-PC-002, minimal). Interest = principal × rate × months; the core makes the schedule. | One row per version and grade A–E; rate above 0 and below 100. |

Seed (`packages/base/src/products/seed.ts`, after the access seed, idempotent): the MVP's one
product, `PL` · Personal loan · `CORE-PL-01`, version 6 published on 2026-11-01 by Leo Santiago:
₱20,000.00 to ₱500,000.00, 6 to 36 months, mobile, web and branch, unsecured, rates A 1.20 ·
B 1.40 · C 1.60 · D 1.80 · E 2.00 percent per month. Fixed IDs: product
`30000000-0000-4000-8000-000000000001`, version `31000000-0000-4000-8000-000000000001`.

Later: other products, product editing, and secured lending (`collateral_types`,
`insurance_types` and their link tables, `max_ltv_percent`).

## Decisioning

Source of truth: `packages/base/src/migrations/1764500000000-create-decisioning.ts`, the seed in
`packages/base/src/decisioning/seed.ts` and the reason-code catalogue in
`packages/base/src/decisioning/reason-codes.ts` (defined in code and seeded, like permissions).
The structure follows the prototype's decision logic: one versioned rule set holds the policy
rules, a simple scorecard that stands in for the AI credit model, bands and grades. Simulated
services (bureau, KYC/AML, core customer profile, core catalogue) have no tables: their seeded
responses live in the simulators (`apps/api/src/adapters`) and their modes in memory.

```mermaid
erDiagram
  TENANTS ||--o{ RULE_SETS : "owns"
  USERS ||--o{ RULE_SETS : "publishes"
  RULE_SETS ||--o{ POLICY_RULES : "contains"
  RULE_SETS ||--o{ SCORECARD_FACTORS : "scores with"
  RULE_SETS ||--o{ SCORE_BANDS : "maps score to outcome"
  RULE_SETS ||--o{ RISK_GRADES : "maps score to grade"
  REASON_CODES ||--o{ POLICY_RULES : "recorded when it fails"

  RULE_SETS {
    uuid id PK
    uuid tenant_id FK
    int version "unique per tenant"
    text status "draft | published | superseded"
    int score_base "560"
    int score_min "450"
    int score_max "820"
    timestamptz effective_from
    uuid published_by FK
  }
  POLICY_RULES {
    uuid id PK
    uuid rule_set_id FK
    text type "knockout | referral"
    int run_order "unique per rule set"
    text kind
    text reason_code FK
    text name
    text passes_when
    text_array sources
    jsonb parameters
  }
  SCORECARD_FACTORS {
    uuid id PK
    uuid rule_set_id FK
    int line_order "unique per rule set"
    text factor
    text factor_name
    text_array sources
    text when_label
    jsonb condition
    int points
    boolean per_year
  }
  SCORE_BANDS {
    uuid rule_set_id PK, FK
    text outcome PK "decline | refer | autoApprove"
    int min_score
    int max_score
  }
  RISK_GRADES {
    uuid rule_set_id PK, FK
    char grade PK "A to E"
    int min_score
    int max_score
  }
  REASON_CODES {
    text code PK
    text type "decline | refer | override | counterOffer"
    text staff_wording
    text borrower_wording
    int sort_order
  }
```

| Table | Purpose | Rules (enforced) |
|---|---|---|
| `rule_sets` | A numbered version of everything a decision uses; decisions will record its id. | `UNIQUE (tenant_id, version)`; at most one `published` per tenant (`rule_sets_one_published`); `score_min < score_max`. |
| `policy_rules` | Knockouts (run before the score, decline) and referral rules (run after it, refer). | `UNIQUE (rule_set_id, run_order)`; `reason_code` must exist. |
| `scorecard_factors` | Points per factor (years as a customer, bureau file, debt-to-income, salary inflows, missed payment). | `UNIQUE (rule_set_id, line_order)`; evaluated by `decisioning/scorecard.ts`. |
| `score_bands`, `risk_grades` | Score to outcome (decline below 600, refer 600–699, auto-approve 700+) and to grade (A 740+, B 700–739, C 600–699, D 560–599, E below 560). | One row per outcome or grade; min ≤ max. |
| `reason_codes` | 16 codes with staff and borrower wording. | `type` is decline, refer, override or counterOffer. |
| `product_versions.auto_approve_max_amount` | Per-product auto-approve limit (prototype: PL ₱300,000). | ≥ 0; the seed sets PL v6 to 300000.00. |

Seed: rule set v1 (fixed id `40000000-0000-4000-8000-000000000001`), published 2026-11-01 by Leo
Santiago: 3 knockouts, 4 referral rules, 10 factor lines, 3 bands, 5 grades. Computed with
rule set v1 on 28 Nov 2026, Maria scores 746 (A, auto-approve) and Joel 610 (C, refer).

## Applications

Source of truth: `packages/base/src/migrations/1764600000000-create-applications.ts` and
`1764700000000-create-bookings.ts`, `1764710000000-add-signature-delivery.ts` and
`1764720000000-create-recommendations.ts`, the
applicants seed in `packages/base/src/applicants/seed.ts`, and the decision engine in
`packages/base/src/decisioning/decide.ts` (a pure function over the stored inputs and a rule set).
Submitting validates the request, calls the bureau, KYC/AML and core customer simulators (each
with `DECISION_SERVICE_TIMEOUT_MS`), decides, and then writes the application, its decision and
two history events in one transaction. After approval (F1 steps 4–6), the e-signature stores the
signed agreement, and booking with maker-checker opens the loan account in core and disburses.

Status after the decision: `approved → signed → booking_requested → booked`, with
`booking_failed` when core is down (a checker releases it again with the same idempotency key).
A referred case goes `referred → recommended → approved | declined` (an approver's Return sends
it back to `referred`, keeping that recommendation round and its reason); an approved recommendation's terms then flow into signing and booking.

```mermaid
erDiagram
  TENANTS ||--o{ APPLICANTS : "has"
  APPLICANTS ||--o{ APPLICATIONS : "applies in"
  PRODUCT_VERSIONS ||--o{ APPLICATIONS : "applied against"
  USERS ||--o{ APPLICATIONS : "created_by"
  APPLICATIONS ||--|| DECISIONS : "decided by"
  RULE_SETS ||--o{ DECISIONS : "version used"
  APPLICATIONS ||--o{ APPLICATION_EVENTS : "history"
  USERS ||--o{ APPLICATION_EVENTS : "actor (null = system)"
  APPLICATIONS ||--o| LOAN_AGREEMENTS : "signed as"
  APPLICATIONS ||--o| BOOKINGS : "booked by"
  USERS ||--o{ BOOKINGS : "requested_by (maker), checked_by (checker)"
  APPLICATIONS ||--o| RECOMMENDATIONS : "reviewed as"
  REASON_CODES ||--o{ RECOMMENDATIONS : "reason_code"
  USERS ||--o{ RECOMMENDATIONS : "recommended_by (officer), decided_by (approver)"

  APPLICANTS {
    uuid id PK "fixed seed ids"
    uuid tenant_id FK
    text full_name
    date date_of_birth
    text employer
    text email "synthetic, for the signing link"
    text mobile "synthetic, for the SMS link"
    text disbursement_account "the borrower's chosen account, booking pays out to it"
  }
  APPLICATIONS {
    uuid id PK
    uuid tenant_id FK
    text reference "APP-1001 onwards, unique"
    uuid applicant_id FK
    uuid product_version_id FK
    numeric amount "15,2"
    int tenor_months
    text purpose
    numeric monthly_income "15,2, declared"
    boolean consent_credit_check
    boolean consent_data_processing
    text consent_terms_version
    timestamptz consented_at
    text status "approved | referred | declined | recommended | signed | booking_requested | booking_failed | booked"
    uuid created_by FK
    timestamptz created_at
    uuid submit_key "unique with created_by"
  }
  DECISIONS {
    uuid id PK
    uuid application_id FK "unique"
    uuid rule_set_id FK
    int rule_set_version
    text outcome "approved | referred | declined"
    int score
    char grade
    text band
    numeric rate "5,2, approvals only"
    numeric monthly_payment "15,2, approvals only"
    text_array reason_codes
    text_array unavailable "bureau | kycAml | coreCustomer"
    jsonb inputs
    jsonb rule_results
    jsonb score_lines
    timestamptz decided_at
  }
  APPLICATION_EVENTS {
    uuid id PK
    uuid application_id FK
    timestamptz at
    uuid actor_id FK "null = system"
    text action "submitted | decided | info_requested | info_received | recommended | approval_approved | approval_declined | approval_returned | sent_for_signature | signed | signature_failed | booking_requested | booking_failed | booked"
    jsonb detail
  }
  LOAN_AGREEMENTS {
    uuid application_id PK "FK"
    jsonb disclosure "exact terms signed"
    char document_hash "SHA-256 of the disclosure"
    text envelope_id
    text certificate "audit certificate"
    timestamptz signed_at
    uuid sent_by FK "null: sent automatically on approval"
    text channel "email | sms | in_branch"
    text sent_to "address or number, null in branch"
    timestamptz sent_at
  }
  BOOKINGS {
    uuid id PK "idempotency key for core"
    uuid application_id FK "unique"
    text status "requested | failed | booked"
    text disbursement_account "10-16 digits"
    uuid requested_by FK "maker"
    timestamptz requested_at
    uuid checked_by FK "checker, never the maker"
    text core_account_number
    text disbursement_reference
    text failure_reason "outage | timeout"
    timestamptz booked_at
  }
  RECOMMENDATIONS {
    uuid id PK
    uuid application_id FK
    int round "1, 2, ... unique per application"
    text outcome "approve | counter_offer | decline"
    numeric amount "15,2, null for decline"
    int tenor_months
    numeric rate "5,2, product rate for the grade"
    numeric monthly_payment "15,2, add-on"
    text reason_code FK "type matches the outcome"
    text note "1-500 chars"
    uuid recommended_by FK "officer"
    timestamptz recommended_at
    text decision "approved | declined | returned, null while pending"
    uuid decided_by FK "approver, never the recommender"
    timestamptz decided_at
    text decision_note
  }
```

| Table | Purpose | Rules (enforced) |
|---|---|---|
| `applicants` | Synthetic applicants the officer applies for. | Seeded once; the contact fields and the chosen disbursement account fill in on rows that have none. |
| `applications` | One submitted application; `status` starts as the decision outcome and moves on through signing and booking. | Amount and income > 0; both consents true; status in the list; `UNIQUE (created_by, submit_key)` so a repeated submit returns the first application; `reference` from an owned sequence starting at 1001. Product limits are checked by the API against the published version. |
| `decisions` | The reproducible decision record: every input read (`inputs`), each rule's result, the score lines, outcome and reason codes, and which sources were unavailable. | One per application; `rate` and `monthly_payment` set if and only if approved. |
| `application_events` | Activity history (who did what and when). | `action` in the list; `actor_id` null for the system. |
| `loan_agreements` | The disclosure the borrower accepted and e-signed, with the envelope and audit certificate, and how it was sent (channel, address, time; null for agreements signed before this was recorded). | One per application; booking uses these terms and checks them against the decision. |
| `recommendations` | One row per recommendation round on a referred case, with the approver's decision. A recommendation inserts the next round; a decision is written once; a Return keeps the round with its reason for return. Rows are never overwritten or deleted. | `UNIQUE (application_id, round)`; terms set if and only if the outcome is not `decline`; `decided_by <> recommended_by`; a returned round has a `decision_note`. Every approval action needs the approver's current limit ≥ the case amount (recommended, or requested for a decline; API, 403 `authority_exceeded`). |
| `bookings` | The booking in core: maker, checker, disbursement account, core account number, disbursement reference, last failure. Its `id` is the idempotency key on every core call. | One per application; `checked_by <> requested_by`; a booked row has an account number, a disbursement reference and a time. |

### Repayment schedule (read from core, not stored)

No lending table holds instalments. PRD principle P2 and the data ownership rule keep schedules in
core: `GET /applications/:id/schedule` (`application.view`, booked loans only, else 409
`not_booked`) asks core through `CoreLoanBooking.getSchedule(bookings.core_account_number)` each
time, checks the instalments against the signed `loan_agreements.disclosure` (every payment = the
signed monthly payment; Σ payment = total repayable, Σ principal = amount, Σ interest = total
interest) and returns them with `reconciled`. A core outage answers 503 `core_unavailable`. The
simulated core calculates the add-on schedule from the terms and booking day (`valueDate`) of the
account it opened: equal payments, rounding in the last instalment's principal/interest, due dates
monthly from the booking day (month-end when the day does not exist). The simulator keeps its accounts in memory and reloads
the booked loans at start-up (`SimulatedCoreRestore`), so schedules survive an API restart.

### Statuses explained

`applications.status`: where the case is now. It only moves forward, by a conditional update in
one transaction with its history event.

| Value | Badge in the backoffice | Means | Set by | Next |
|---|---|---|---|---|
| `approved` | Approved | Auto-approved; the disclosure is ready to sign. | System, on submit | `signed` |
| `referred` | Referred | Needs a person: grey-zone score, a referral rule, or a service was down (manual review). | System, on submit; an approver's Return | `recommended` |
| `recommended` | Awaiting approval | The officer recommended approve, counter-offer or decline with a reason; waits for an approver within their limit. | Loan officer (`terms.recommend`) | `approved`, `declined` or `referred` |
| `declined` | Declined | A knockout failed or the score is below 600, or an approver declined a referred case. Final. | System, on submit; approver | none |
| `signed` | Signed | Borrower accepted and e-signed; `loan_agreements` holds the exact terms. | Loan officer (`application.create`) | `booking_requested` |
| `booking_requested` | Booking requested | Checklist passed; the maker confirmed the booking to the borrower's chosen account; waiting for a second person. | Loan operations (`booking.create`) | `booked` or `booking_failed` |
| `booking_failed` | Booking failed | Core was down or timed out during release. Nothing was booked or paid twice; a checker can retry. | System, on a core failure during the checker's release | `booked` (retry) or `booking_failed` again |
| `booked` | Disbursed | Loan account opened in core **and** the money disbursed. Final here; core owns the loan from now on. | Loan operations supervisor (`booking.check`, never the maker) | none |

An e-signature failure does not change the status: the case stays `approved` and a
`signature_failed` event is added.

`bookings.status`: the booking row, created when the maker requests booking.

| Value | Means | Account opened | Money disbursed | Application status |
|---|---|---|---|---|
| `requested` | Waiting for the checker. | No | No | `booking_requested` |
| `failed` | The last release hit a core outage or timeout (`failure_reason`). | Maybe: a filled `core_account_number` means yes and the disbursement failed | No | `booking_failed` |
| `booked` | Both core calls succeeded; the account number, disbursement reference and time must all be set (`bookings_booked_complete`). | Yes | Yes | `booked` (Disbursed) |

`decisions.outcome` (`approved`, `referred`, `declined`) is what the automated decision said; it
never changes after the application moves on, so the decision can be replayed.

`application_events.action`: `submitted` (officer submitted), `decided` (system; outcome and
reason codes), `info_requested` and `info_received` (loan officer; the documents from a fixed list, and the
verified income on receipt; the application lists each requested document as waiting or received),
`recommended` (officer; outcome, terms, reason code), `approval_approved`, `approval_declined`,
`approval_returned` (approver; note for decline and return), `sent_for_signature` (the system
automatically on approval, or the officer on a retry; channel and address), `signed` (the borrower, so no
staff actor; envelope id and signer name), `signature_failed` (offer stays approved),
`booking_requested` (disbursement account), `booking_failed` (reason and step: account or
disbursement), `booked` (loan account and disbursement reference; shown as "Booked and
disbursed").

Seed (`seedApplicants`, after the access seed): Maria Santos (born 1990-05-12), Joel Reyes
(1996-02-20) and Rosa Villanueva (1979-09-03), with synthetic `example.test` emails and
`+63 917 555 01xx` mobiles and synthetic disbursement accounts (Maria 001234567890, Joel
009876543210, Rosa 005551234567; each filled in on existing rows that have none), ids `50000000-0000-4000-8000-00000000000{1..3}`,
the same ids the simulators answer for. Employers are assumptions. Applications are not seeded.

## Audit log

Every action that changes data or access, per bank, append-only and hash-chained (PRD
LND-PLT-004, change `add-audit-log`; AGENTS.md › Audit log).

```mermaid
erDiagram
  TENANTS ||--o{ AUDIT_EVENTS : "chain per bank"
  USERS ||--o{ AUDIT_EVENTS : "actor (null = system)"
  AUDIT_EVENTS {
    uuid id PK
    uuid tenant_id FK
    bigint seq "1, 2, ... per tenant, no gaps"
    timestamptz at "milliseconds, set by the service"
    uuid actor_id FK "null = the system"
    text actor_name "name at that moment"
    text category "application | user | simulator | sign_in"
    text action "e.g. booked, user.limit_changed"
    text entity_type
    text entity_id
    text entity_label "APP-1005, Ben Ocampo, CreditBureau"
    jsonb detail "before/after, or the step's detail"
    text prev_hash "null only for seq 1"
    text hash "sha256(prev_hash + canonical content)"
  }
```

| Rule | How |
|---|---|
| Never updated or deleted | Trigger `audit_events_append_only` (`BEFORE UPDATE OR DELETE`) raises an error. TRUNCATE is not blocked (tests reset the database with it). |
| One chain per bank, in order | `UNIQUE (tenant_id, seq)`; `CHECK ((seq = 1) = (prev_hash IS NULL))`; `AuditService.record()` takes a per-bank advisory lock in the caller's transaction, reads the last row, and inserts `seq + 1` with the hash. |
| Written with the action | In the action's own transaction: application steps through `ApplicationEvents.write()` (also writes `application_events`), user changes in `AccessService`, sign-ins in `login()`; simulator switches (in memory) right after, in a transaction of their own. |
| What is recorded | Application steps; `user.invited`, `user.renamed`, `user.email_changed`, `user.role_changed`, `user.limit_changed`, `user.deactivated`, `user.reactivated` (before/after); `simulator.mode_changed`; `sign_in.succeeded`, `sign_in.refused` (`wrong_password`, `inactive`) for existing accounts. Not reads; not unknown emails. |
| Verification | `GET /audit-events/verify` recomputes every hash in `seq` order and reports `{ intact, count, brokenAt }`. |

## How the API uses it

| Rule | Where |
|---|---|
| Every protected endpoint declares a permission key; the guard checks the caller's keys via `user_roles → role_permissions`. | `packages/core/src/access/permissions.guard.ts` |
| Callers are identified by a session token (`Authorization: Bearer`, ADR-003 R3); inactive users get 401 `user_inactive`. | `AccessService.resolve` |
| A user needs an authority limit (₱1 to ₱10,000,000) if and only if their role grants `application.approve`. | `AccessService.checkLimit` |
| You cannot deactivate yourself (409 `self_deactivation`); the last active holder of `users.manage` keeps it (409 `last_admin`). | `AccessService.update` |
| Duplicate email in any letter case → 409 `email_taken`. | `users_tenant_email_unique` + `AccessService.saveUnique` |
| `GET /products` and `GET /products/:code` need `products.view` and return only the caller's bank's published versions; a core catalogue outage returns the product with no core name and `coreAvailable: false`. | `ProductsService` |
| `GET /decisioning/config` needs `decisioning.view` and returns the published rule set, reason codes and product limits of the caller's bank. `GET /simulated-services` and `PATCH /simulated-services/:key` need `simulators.manage`. | `DecisioningService`, `SimulatedServicesController` |
| `GET /applicants` and `POST /applications` need `application.create`; `GET /applications` (optional `status` filter, comma-separated, used by the Closing and booking lists; each row carries a booking summary from `bookings`) `GET /applications/:id` and `GET /applications/next-steps` (sidebar counts of cases waiting for the caller, by permission) need `application.view`. Field errors come back together with stable codes; a bureau, KYC/AML or core customer failure refers the application for manual review instead of declining it. | `ApplicationsService`, `decide` |
| `POST /applications/:id/signature` needs `application.create`; `POST /applications/:id/booking` needs `booking.create`; `POST /applications/:id/booking/release` needs `booking.check` and refuses the maker (403 `maker_checker`). Each moves the status only from the expected one (409 `not_signable` / `not_bookable`); an e-signature or core failure answers 503 and is recorded. | `BookingService` |
| `GET /audit-events` (newest first, 50 per page, `category`, `q`, `from`, `to`, cursor `before`) and `GET /audit-events/verify` need `audit.view` and see only the caller's bank. | `AuditService`, `AuditController` |
| Changes to users are saved one at a time per bank, so two admins saving at the same moment can't leave the bank without an admin or give someone two current limits. | `AccessService.lockTenant` (PostgreSQL advisory lock, released when the save ends) |

## Later (not in the MVP)

- Role editor: create from a template, rename, toggle permissions (`roles.manage`), with
  maker-checker on role and limit changes (PRD LND-PC-005) and blocks on unsafe combinations
  (for example one role holding both `booking.create` and `booking.check`).
- Several roles per user: drop `user_roles_one_role`.
- Approval matrix by product and risk grade (PRD LND-WF-004) as versioned configuration; the
  per-user `authority_limits` stay as each person's ceiling.
- Audit log: logging reads and data access (LND-CMP-010), export and retention, and anchoring the
  latest hash outside the database.
