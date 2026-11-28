## 1. UI on demo data (revised to follow the prototype's decision structure)
- [x] 1.1 Decisioning types, demo data (rule set v1: knockouts, scorecard factors, bands, grades, referral rules, reason codes with borrower wording), data seam, query keys and options
- [x] 1.2 Simulated services types, demo data (bureau, KYC and AML, core customer profile, core catalogue; seeded applicants), data seam
- [x] 1.3 Route `/configuration/decisioning`: header with the rule set version, read-only note, tabs: Policy rules (one table, coloured type), Scoring model (scorecard, band bar, grades), Reason codes
- [x] 1.4 Route `/configuration/simulated-services`: simulation banner, service cards with seeded behaviour and a mode switch (local state, not connected note)
- [x] 1.5 Navigation items and all text in messages/en.json; shadcn toggle group
- [x] 1.6 Component tests: decisioning page header and versions, rules in order, bands and grades, triggers and reason codes, read-only; services list, outage switch, timeout and back, not-connected note; labels from messages

## 2. Contracts
- [x] 2.1 `CreditBureau`, `KycAmlCheck` and `CoreCustomerProfile` ports in packages/contracts (unavailable error reused)

## 3. API
- [x] 3.1 Bureau, KYC/AML and core customer simulators with seeded responses and modes; mode registry seeded from env (incl. the core catalogue); unit tests for responses, outage, timeout and env parsing
- [x] 3.2 Decisioning tables (versioned rule sets, policy rules, scorecard factors, bands, grades, reason codes with borrower wording), migration, seed; unit test that the scorecard gives Maria 746 and Joel 610; e2e: seeded values, idempotent seed; docs/ERD.md
- [x] 3.2a `auto_approve_max_amount` on product versions (PL 300000.00): migration, seed, API field, product detail page; docs/ERD.md; e2e and component tests
- [x] 3.3 Permissions `decisioning.view` and `simulators.manage` for the tenant administrator; access e2e permission list updated
- [x] 3.4 `GET /decisioning/config`; e2e: Leo 200, Marco 403, no session 401
- [x] 3.5 `GET /simulated-services`, `PATCH /simulated-services/:key`; e2e: switch to outage takes effect, invalid mode 400, unknown service 404, Paolo 403 with the mode unchanged

## 4. Backoffice on the API
- [x] 4.1 Loaders and queries through the `/api` proxy; areas in `PROXIED` with proxy tests
- [x] 4.2 Mode switch as a mutation that invalidates the services query; no-access states for both pages; permissions in the Users and roles list; component tests

## 5. Docs
- [x] 5.1 AGENTS.md: proxy areas, simulators and their env variables; `.env.example` for the new simulator variables
