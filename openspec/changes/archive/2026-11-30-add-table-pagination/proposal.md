## Why
Every work list shows all its rows at once, with search and filters only on Users (role) and the
audit log. As cases pile up (the demo history alone adds 42), Applications, the closing lists and
the audit log become long scrolls with no way to narrow them. The audit log loads 50 events at a
time with "Load more", so you cannot see how many there are or jump to the oldest. PRD 5.1 asks
for work queues staff can work through; LND-PLT-004 asks for a searchable audit log.

## What Changes
- **Pagination bar** under every work list, as in the shadcn data table: the row count on the
  left ("1–10 of 68"), then rows per page (10, 20, 30, 50; 10 by default), "Page 1 of 7", and
  first, previous, next and last buttons.
- **Search and filters** above every work list:
  - Applications: search by reference or applicant; status, product and From / To submitted date.
  - Work queues, Approvals, Booking, Disbursements, Booking exceptions: search by reference or
    applicant; From / To submitted date; a status filter where the list holds more than one status
    (Booking: signed or booking requested); Approvals also filters within or above the user's limit.
  - The search and filters sit inside the table card, in one row on wide screens (the search takes
    the free width); status filter options show a dot in the status colour.
  - Users: search by name or email; role (as today) and status filters.
  - Products: search by code or name.
  - Reports › Origination funnel's stalled-cases list: search by reference or applicant.
  - Audit log: its search, category and date filters stay.
  - Changing the search or a filter goes back to page 1; a filter with no match says so, with a
    way to clear the filters.
- **Roomier tables**: more padding in every table's header and cells (shared shadcn table).
- **Audit log by pages from the server**: `GET /audit-events` takes `page` and `pageSize` and
  returns the page with the total, replacing the "Load more" cursor.
- **Every list asks the server**: `GET /applications` (Applications, Work queues, Approvals,
  Booking, Disbursements, Booking exceptions) and `GET /users` take the search, filters, dates,
  `page` and `pageSize` and return one page with the total, so the browser never loads every row.
  Without `page` they keep returning the full list (the Dashboard counts from it).
- **State in the URL**: each list's search, filters, page and page size live in the address
  (`/applications?q=joel&status=declined&page=2`), so reload, back / forward and shared links keep
  the view; the page prefetches exactly that view.
- Dashboard tables and small reference tables (a case's decision record, decisioning rules,
  funnel by product, the permission matrix) get no pagination bar. The Dashboard's Audit trail
  widget, which reads the audit log's first page for its latest activity, moves to the paged
  request; what it shows is unchanged.

## Capabilities

### New Capabilities
- `data-tables`: how work lists page, search and filter.

### Modified Capabilities
- `audit-log`: "Searching the audit log" pages by page number with a total; "Audit log page" uses
  the pagination bar instead of "Load more".
- `loan-applications`: the application list API gains a paged, filtered form.
- `user-role-administration`: the users list API gains a paged, filtered form.

## Impact
`packages/base/src/audit/` (page and page size, total count), `apps/api/test/audit.e2e-spec.ts`;
`apps/backoffice`: a shared pagination bar and table toolbar in `src/components/`, the list views
in `features/applications`, `users-roles`, `products`, `audit`, `reports` (stalled cases), the
Dashboard's Audit trail widget in `features/dashboard` (same display, paged request),
`messages/en.json`, tests. `packages/base/src/applications/` and `access/` (paged list
queries), their e2e tests. No database or permission change, no new dependency.

**Out of scope**: server paging for Products (one product) and a funnel step's stalled cases (at
most 100, already one request per step): they page in the browser but keep their state in the URL;
sortable columns, saved filters, row selection.
