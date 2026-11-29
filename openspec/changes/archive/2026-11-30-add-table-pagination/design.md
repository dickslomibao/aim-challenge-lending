## Context
Applications, the closing lists (`ClosingView` for queues, approvals, booking, disbursements,
exceptions), Users, Products and the stalled-cases sheet render every row they load. Users has a
role filter; the audit log has search, category and dates and pages with a `before` cursor and
"Load more" (`useInfiniteQuery`). The list endpoints except the audit log return every row.

## Goals / Non-Goals
- Goal: the shadcn data-table pagination bar (screenshot), search and filters on every work list.
- Non-goal: sorting, saved filters, row selection; server paging for Products and a step's
  stalled cases (they page in the browser with their state in the URL).

## Decisions
### 1. The server pages, searches and filters; the URL holds the view
- `GET /applications` with `page` or `pageSize` returns `{ items, total, page, pageSize }`, newest
  first, filtered by `status` (comma list, as today), `q` (reference or applicant, ILIKE, escaped),
  `product` (code), `from` / `to` (Manila submission day) and `limit` (`within` / `above`: the
  recommended amount or, without one (a decline), the requested amount, against the caller's
  current authority limit, as the next-step counts). Without them it returns the full array as today (the Dashboard counts from it).
- `GET /users` with `page` or `pageSize` returns the same shape, filtered by `q` (name or email),
  `role` and `status`; without them the full array (role summaries and the Dashboard use it).
- A shared parser (`packages/base/src/common/paging.ts`) reads `page` (≥ 1) and `pageSize`
  (10/20/30/50, default 10 for lists, 50 for the audit log): `page_invalid`, `page_size_invalid`.
- The backoffice keeps each list's view in the URL. The plain helpers (`readListView`, `paramsOf`,
  `toSearchParams`) live in `src/lib/table/list-view.ts`, with no `"use client"`, because the pages'
  server prefetch calls them (a server component cannot call a function from a client module); the
  hook `useListParams` (`use-list-params.ts`, client) uses them. The hook reads
  `useSearchParams`, writes with `router.replace` (no history entry per keystroke; the search is
  written 300 ms after typing stops), and resets `page` when a filter changes. The list's query key
  holds the view; `placeholderData: keepPreviousData` keeps the rows on screen while the next page
  loads. Each `page.tsx` reads `searchParams` and prefetches exactly that view (ADR-002 R1).
- Products and a step's stalled cases keep paging in the browser (`pageOf`) but read and write
  their search and page in the URL the same way (the stalled cases with a `cases_` prefix).
- An old `/applications?new=1` link opens the New application sheet and removes only `new`,
  keeping the list's view in the URL.

### 2. Shared components (shadcn only)
- `DataTablePagination` (`src/components/data-table-pagination.tsx`): the bar from the shadcn data
  table: "{from}–{to} of {total}" on the left (no row selection), "Rows per page" (shadcn Select:
  10, 20, 30, 50), "Page {n} of {pages}", and four icon Buttons (first, previous, next, last),
  disabled at the ends, with accessible labels. It takes `{ page, pageSize, total }` and callbacks,
  so it serves client and server paging alike.
- `TableToolbar` (`src/components/table-toolbar.tsx`), the first row inside the table card: a search
  input (shadcn InputGroup with a search icon) that takes the free width, filter Selects
  (`FilterSelect`, options may carry a dot in a status colour via `statusColor`) and From / To
  calendars (`DateRangeFilter`, the shared DatePicker), plus "Clear filters" when any is set; one
  row on wide screens, wrapping on narrow ones. Users and the audit log move their toolbars into
  the card too.
- An empty-match row: "No results match your search or filters" with Clear filters.
No new dependency: the bar does not need TanStack Table.

### 3. Filters per list
Dates compare the Manila submission day on the server (inclusive, open ends).
Applications: status (all statuses), product, From / To. Closing lists: From / To, status when the list spans
more than one (Booking: signed, booking requested); Approvals: within / above your limit (the column the
list already computes). Users: role, status. Products: none (search only). Search matches
reference and applicant name (applications), name and email (users), code and name (products),
case-insensitive.

### 4. Audit log by pages
`AuditService.list` takes `page` (≥ 1) and `pageSize` (10/20/30/50, default 50) instead of
`before` (its filters and page also live in the URL), runs the filtered query with `LIMIT/OFFSET` ordered by `seq DESC` plus a `count(*)` with
the same filters, and returns `{ events, total, page, pageSize }`. Invalid values are 400
`validation` (`page_invalid`, `page_size_invalid`). The page uses `useQuery` keyed by filters, page
and page size (placeholder data keeps the old page while the next loads) and the shared bar;
"Load more" goes. The page prefetches page 1. The Dashboard's Audit trail widget (and its
prefetch in `features/dashboard/data.ts`) reads page 1 through the same paged query and takes the
four newest events, so its "Latest activity" and "last …" stay as they are.

### 5. Roomier tables (visual)
The shared shadcn table gets more room: header cells `h-11 px-3` (was `h-10 px-2`), body cells
`px-3 py-3.5` (was `p-2`). Every table follows, Dashboard included.

## Risks / Trade-offs
- [Two list shapes on one endpoint] → the paged form only when `page` / `pageSize` is sent; the
  array form stays for the Dashboard and the role summaries. Documented in the API and specs.
- [Offset paging while events arrive] → a new event shifts rows by one between pages; acceptable
  for an audit view (the cursor's guarantee is not needed for reading).

## Migration Plan
None.

## Open Questions
None.
