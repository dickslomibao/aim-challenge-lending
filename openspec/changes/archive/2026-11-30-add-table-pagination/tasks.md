# Tasks

## 1. Shared table pieces
- [x] 1.1 Paging helpers (`pageOf`, `matchesSearch`), `DataTablePagination`, `TableToolbar`, empty-match row; messages (design 1-2). Verify: unit tests for `pageOf` and `matchesSearch`; component tests for the bar (counts, page label, disabled ends, rows per page).

## 2. Lists
- [x] 2.1 Applications: search, status and product filters, pagination (design 3). Verify: tests "Paging Applications", "Rows per page", "Search narrows the list", "Filter by status", "Search from a later page", "Nothing matches".
- [x] 2.4 From / To submitted-date filter on Applications and the closing lists; toolbars inside the card in one row (Users, audit log moved in); status dots in status filters; roomier table cells (design 2, 3, 5). Verify: component test "Submitted between two dates" (the dates go to the server; e2e "filters by status, product and submission day"); users tests on the new toolbar; "Empty list" (the table, search and bar stay on an empty list).
- [x] 2.2 Closing lists (queues, approvals, booking, disbursements, exceptions): search, status where several, Approvals limit filter, pagination. Verify: component tests per kind (status filter on Booking, limit filter on Approvals, paging).
- [x] 2.3 Users (search, role, status), Products (search), stalled-cases sheet (search), each with pagination. Verify: component tests.

## 3. Audit log
- [x] 3.1 `GET /audit-events` with `page` / `pageSize` and `total` (design 4). Verify: e2e "Paging" (50 + 10, total 60), "Invalid paging", existing filter and refusal tests.
- [x] 3.2 Audit log page on the shared bar, pages from the server. Verify: component test "Paging the log"; existing audit page tests.
- [x] 3.3 Dashboard Audit trail widget and its prefetch on the paged query (design 4). Verify: the dashboard tests "Intact chain" and "Latest activity" still pass against the paged response.

## 3b. Server paging and URL state
- [x] 3.4 Shared paging parser; `GET /applications` paged form (q, status, product, from, to, limit, page, pageSize) and `GET /users` paged form (q, role, status) (design 1). Verify: e2e "Search, filter and page", "Above the approver's limit", "Full list without paging", "Users by role and search", invalid values.
- [x] 3.5 `useListParams` (URL state, debounced search, page reset); Applications, closing lists and Users on the paged requests with prefetch of the URL's view; audit log, Products and stalled cases on URL state (design 1). Verify: hook unit tests; component tests "Next page from the server", "Reload keeps the view"; the earlier list tests on the new requests.

## 4. Verification and docs
- [x] 4.1 AGENTS.md "Where to edit": the shared table pieces. Verify: text matches the code.
- [x] 4.2 Full checks: lint, backoffice `tsc --noEmit`, `pnpm test`, `pnpm test:e2e`, `openspec validate add-table-pagination`. Verify: all green.
