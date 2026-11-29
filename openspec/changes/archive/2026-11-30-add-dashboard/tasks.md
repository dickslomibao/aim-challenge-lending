# Tasks

## 1. Dashboard
- [x] 1.1 `features/dashboard` view and widgets; `page.tsx` + `loading.tsx` with per-permission prefetch; `dashboard.*` messages (design 1-3). Verify: component tests "Greeting", "Nothing to show" (no request), "Approver", "Checker", "Loan officer steps", "Approver steps", "Operations steps", "With an approver", "Funnel numbers", "Intact chain", "Latest activity", "Staff by role", "Bureau outage", `dayPart` unit tests, "Officer's pipeline", "Officer's trend", `dailyFromList` unit test, `pipeline` unit tests, "Newest first", "Funnel unavailable".

- [x] 1.2 Funnel daily series (design 4). Verify: e2e "A week with F1, F2 and Rosa today".
- [x] 1.3 Growth labels and daily chart (shadcn chart) on the origination widget; `previousPeriod` (design 4). Verify: component test "Growth against the previous 30 days" and "Daily chart card", "Choosing a month", `months` unit tests; `previousPeriod` unit tests.
- [x] 1.4 Demo history script (design 5). Verify: run on the test DB with the API on 3996: 42 cases over 60 days, 25 in the last 30 vs 17 before; a second run does nothing; case page and schedule load; audit chain intact.

- [x] 1.5 Outage summary in the funnel and the Outage resilience card (design 4a). Verify: e2e "Bureau outage and a booking retry"; component test "Outages handled" and no card without `reports.view`.

## 2. Verification and docs
- [x] 2.1 AGENTS.md "Where to edit" / One app, one shell: the Dashboard's widgets and where they live. Verify: text matches the code.
- [ ] 2.2 Full checks: backoffice lint, `tsc --noEmit`, `vitest run`, `openspec validate add-dashboard`; manual look as Paolo, Rina, Lara, Leo and Diane. Verify: all green.
