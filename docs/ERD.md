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

| Permission key | Level | Title | Loan officer | Approver | Loan operations | Ops supervisor | Tenant admin |
|---|---|---|:-:|:-:|:-:|:-:|:-:|
| `application.create` | manage | Create applications | ✓ | | | | |
| `referral.review` | manage | Review referred cases | ✓ | ✓ | | | |
| `terms.recommend` | manage | Recommend amount and terms | ✓ | | | | |
| `application.approve` | manage | Approve within their limit | | ✓ | | | |
| `booking.create` | manage | Book loans in core | | | ✓ | | |
| `booking.check` | manage | Check bookings | | | | ✓ | |
| `users.view` | view | View users | | | | | ✓ |
| `users.manage` | manage | Manage users | | | | | ✓ |
| `roles.view` | view | View roles | | | | | ✓ |
| `roles.manage` | manage | Manage roles (role editor, later) | | | | | ✓ |
| `permissions.view` | view | View permissions | | | | | ✓ |
| `products.view` | view | View products | | | | | ✓ |
| `decisioning.view` | view | View decisioning | | | | | ✓ |
| `simulators.manage` | manage | Switch simulated services | | | | | ✓ |
| `reports.view` | view | View reports | | ✓ | | | ✓ |

Role keys: `loanOfficer`, `approver`, `opsMaker`, `opsChecker`, `tenantAdmin`.

### Users

| User | Email | Role | Authority limit | Used in |
|---|---|---|--:|---|
| Paolo Tan | paolo.tan@whitebank.test | loanOfficer | – | F2: reviews Joel Reyes, recommends ₱120,000 / 36 mo |
| Ben Ocampo | ben.ocampo@whitebank.test | approver | ₱100,000 | Limit breach: cannot approve ₱120,000 |
| Rina Aquino | rina.aquino@whitebank.test | approver | ₱1,000,000 | F2: approves within authority |
| Marco Bautista | marco.bautista@whitebank.test | opsMaker | – | F1, F2: books (maker) |
| Lara Gomez | lara.gomez@whitebank.test | opsChecker | – | F1, F2: checks booking (checker) |
| Leo Santiago | leo.santiago@whitebank.test | tenantAdmin | – | Users and roles screen |

Fixed IDs (stable for tests and links): tenant `00000000-0000-4000-8000-000000000001`;
users `10000000-0000-4000-8000-00000000000{1..6}` in the order Paolo, Ben, Rina, Marco, Lara, Leo;
roles `20000000-0000-4000-8000-00000000000{1..5}` in the order loanOfficer, approver, opsMaker,
opsChecker, tenantAdmin.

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
Santiago: 3 knockouts, 4 referral rules, 10 factor lines, 3 bands, 5 grades. Seeded applicants
(synthetic, ids `50000000-0000-4000-8000-00000000000{1..3}`: Maria Santos, Joel Reyes, Rosa
Villanueva) exist only in the simulators until the F1 change stores applicants. Computed with
rule set v1, Maria scores 746 (A, auto-approve) and Joel 610 (C, refer).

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
| Changes to users are saved one at a time per bank, so two admins saving at the same moment can't leave the bank without an admin or give someone two current limits. | `AccessService.lockTenant` (PostgreSQL advisory lock, released when the save ends) |

## Later (not in the MVP)

- Role editor: create from a template, rename, toggle permissions (`roles.manage`), with
  maker-checker on role and limit changes (PRD LND-PC-005) and blocks on unsafe combinations
  (for example one role holding both `booking.create` and `booking.check`).
- Several roles per user: drop `user_roles_one_role`.
- Approval matrix by product and risk grade (PRD LND-WF-004) as versioned configuration; the
  per-user `authority_limits` stay as each person's ceiling.
- Audit log of user, role and limit changes (PRD LND-PLT-004).
