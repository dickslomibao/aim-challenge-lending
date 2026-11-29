# Tasks

## 1. API
- [x] 1.1 `ReportsModule` with `ReportsService.originationFunnel()` and `GET /reports/origination-funnel` (`reports.view`), registered in the app (design 1, 2). Verify: e2e "F1 and F2 in the funnel" (3 submitted, 2 approved 67%, 1 booked 50% ₱150,000.00, 1 declined, 0 in review), "Still in review", "Personal loan row", "Outside the period", "Refused caller", "Invalid period", the default last-30-days period, and another bank's applications never counted.
- [x] 1.2 Approval paths, money funnel and stall counts in the funnel response; `GET /reports/origination-funnel/cases` with the `application.view` check (design 2a); calendar-day check shared (design 2b). Verify: e2e "One automatic, one after review" (1, 1, 50%), "Counter-offer in pesos" (₱400,000.00 / ₱270,000.00 / ₱150,000.00, reduced ₱80,000.00), "Stalled steps", "Who is waiting" (Maria, ₱150,000.00, 0 days), "Longest waiting first" (Maria 3 days, then Joel 0), the list's invalid period, "Counts without names" (Leo 403 on cases, 200 on the funnel), `stage_invalid`; audit log date tests still green.

## 2. Backoffice
- [x] 2.1 Proxy area `reports`; `features/reports` types, mapping, `funnelQuery`, `data.ts`; messages. Verify: route test forwards `reports`; mapping unit test.
- [x] 2.2 Origination funnel page and view (design 3) with `loading.tsx`. Verify: component tests "Rina reads the funnel", "Changing the period" (request with the new from/to), "No access" (Paolo: message, no request), and empty period.
- [x] 2.3 Approval paths, money and "Where cases stall" cards with the case Sheet (design 3). Verify: component tests "Opening a stalled step" (Maria's reference links to the case, ₱150,000, 0 days), money and paths shown, steps without `application.view` are not clickable.

## 3. Verification and docs
- [x] 3.1 AGENTS.md proxy allowlist; F1/F2 plan and Overview artifacts (Reports built). Verify: text matches the code.
- [x] 3.2 Full checks: lint, backoffice `tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, `openspec validate add-origination-funnel`; live run on 3996 against the test DB (F1, F2, Rosa, then the funnel as Rina). Verify: all green.
