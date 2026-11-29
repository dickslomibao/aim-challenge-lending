## Context
`/` (`app/(shell)/page.tsx`) is empty. The data already exists behind permission-checked endpoints,
each with a backoffice query and key: next-step counts (`applicationsKeys.nextSteps`, also used by
the sidebar badges), the application list (`applicationsKeys.list`, newest first), the funnel
(`reportsKeys.funnel`, `defaultPeriod()`), and the chain check (`auditKeys.chain`).

## Goals / Non-Goals
- Goal: a useful home per role with no new API.
- Non-goal: new endpoints (the funnel gains a field only), configurable widgets, charts beyond the
  origination trend, the submissions trend and the pipeline bar.

## Decisions
### 1. Reuse endpoints, no dashboard API
Each widget calls the endpoint its feature already uses, with the same query key, so the sidebar
badges and the dashboard share one cached request. The API already filters by permission (next
steps are 0 for steps a user cannot act on; each endpoint is guarded). A combined `GET /dashboard`
would duplicate those checks; rejected.

### 2. Page and prefetch (ADR-002)
`page.tsx` (+ `loading.tsx`) prefetches, per permission, only the queries whose widgets the user
sees: next steps (`hasNextSteps`), list (`application.view`), funnel for the default period
(`reports.view`), chain (`audit.view`), then renders `DashboardView` in a `HydrationBoundary`.
`features/dashboard/data.ts` holds the server loaders (calling the features' `data.ts`).

### 3. Widgets
`DashboardView` (client) decides visibility with `useCan`, and each widget runs its own `useQuery`
with its own loading skeleton and error (Try again) state:
- Greeting: "Good morning / afternoon / evening, {name}" by `dayPart(now)` (`greeting.ts`, Manila
  hour; `useNow` refreshed each minute), with `useSession()` name and the role's name from `usersRoles.roles.<roleKey>.name`, as the
  sidebar's user menu does (`nav-user.tsx`); the seeded role keys are the only ones in this release.
- WorkWaiting: cards from `nextStepsQuery` (and, for "with an approver", the list query: cases
  `recommended` whose recommendation is by the signed-in user's name; "above your limit": awaiting
  approval with the decided amount (counter-offer, else the request) over the session's
  `authorityLimit`; "coming up": `referred`; "with the checker": `booking_requested` with `booking.requestedBy` =
  the user's name; all `listCount` in `steps.ts`). The cards fill their row: one full width, two in
  halves, three or more in thirds. for the steps the user holds (mapping as above), each a
  link (`/applications`, `/work/queues`, `/work/approvals`, `/closing/booking`, `/closing/exceptions`);
  0 shows "Nothing waiting".
- OriginationGlance: `funnelQuery(defaultPeriod())`: submitted, approval rate, straight-through
  rate, booked value, still in review, declined (three rows of two) (whole percent, `usePeso`), link to the report.
- AuditStatus: chain query: intact + count, or broken at seq; link to the audit log. Below it,
  "Latest activity": the first four events of the audit log's first page (`auditEventsQuery(noFilters)`,
  the log's own key, prefetched with `prefetchInfiniteQuery`), each one line: actor (or System),
  the action's label (`audit.actions.*`, raw name as fallback), the record label and a relative
  time (`useFormatter().relativeTime` with `useNow` refreshed each minute); the newest one's time
  also shows as "last …" beside the count.
- PeopleGlance (`users.view`): `usersQuery`: active and inactive totals, active users per seeded
  role (`usersRoles.roles.*.name`), link to Users and roles.
- ServicesStatus (`simulators.manage`): `simulatedServicesQuery`: each service name with a mode
  pill (working green, outage red, timeout amber) and a summary line, link to Simulated services.
- Each widget's link to its full page is a small outline button.
- PipelineGlance (`application.view`, full width): a segmented bar (each stage's share, solid
  `bar` colour, the counts in its accessible label) above the stage tiles; from the list query
  (no extra request),
  `pipeline()` (`pipeline.ts`) counts stages (referred + recommended = in review, approved, signed,
  booking requested + failed = in booking with the failed count, booked = disbursed, declined) and
  for the chosen month (the shared month picker, current by default): the applications submitted
  then, their requested total (decimal.js) and their stages as they are now.
- SubmissionsChart (`application.view` without `reports.view`): `dailyFromList(list, period)`
  (`pipeline.ts`) counts the list by Manila submission day over the default period, submitted and
  now-booked, the funnel's daily shape; the same card, month picker and area
  chart as `DailyTrend` ("Applications per day"), the chosen month's days. No extra request.
- RecentApplications: first five of the list query; reference link, applicant, amount
  (`approvedTerms?.amount ?? amount`), `StatusBadge`.
Layout: the pipeline first, then the work cards, a two-column grid (origination, audit, users and
roles, simulated services, outage resilience), the daily chart and the recent list,
shadcn-only, semantic tokens, cards with `shadow-xs`.

### 4. Daily series and growth
`ReportsService.originationFunnel` adds `daily`: `generate_series(from, to)` left-joined to the
period's applications by Manila submission day, counting submitted and now-booked (the funnel's
cohort rule). The Dashboard also reads the funnel for `previousPeriod(period)` (the same length
just before) for growth labels: percent for counts and money (New when the previous was 0),
points for rates; display only. The daily chart is its own card (`DailyTrend`) under the
Origination card, reading the funnel for a month (`monthPeriod`: the 1st to the month's end, or
to today for the current month; `months.ts`), the current month by default and the last twelve
from a shadcn Select; the page prefetches the current month; it is the shadcn `chart` (Recharts AreaChart): submitted
(`--info`) and booked (`--brand-accent`) per day. The Recharts parts come from
`@whitebank/ui/components/chart-primitives` (a re-export in packages/ui), so the backoffice does
not depend on Recharts directly (ADR-001 R5).

### 4a. Outage summary and card
The funnel response gains `outages` for the period's cohort: from `decisions.unavailable`
(non-empty: decided during an outage; by outcome; per source) and the case history
(`booking_failed` / `signature_failed` events: attempts, distinct cases, and cases now booked /
signed or beyond). `OutageResilience` (`reports.view`) shows it for the month picker's month
(same request as the daily chart), with source names from `simulatedServices.services.*`.

### 5. Demo history
`apps/api/src/demo-history.ts` (`db:demo-history`): signs in as Paolo, Rina, Marco and Lara and
drives the real API through 42 cases in a fixed mix (auto-approved and booked, signed, booking
requested, counter-offer approved and booked, approved after review, declined after review,
awaiting approval, referred, declined), so every case is complete; a referred Maria case is taken
through approval when its scenario needs it signed. It then subtracts N days from every timestamp
column of the case's own rows (tables with `application_id`, and `applications`), more cases in
recent days so the last 30 days grow on the 30 before. Audit events keep their real times
(append-only). It runs once (stops if `purpose = 'Demo history'` rows exist). It uses the running API
when one answers at `API_URL` (default :3000), otherwise starts the API in-process on a free port
and closes it at the end; it stops before adding anything if a simulated service is not Working
(read as Leo).

### 6. Light-theme cards (visual)
Light cards move from white to a soft slate (`--card: var(--wb-slate-025)`, #fafafc) so cards,
tables and widgets lift off the white page and sidebar, as dark mode puts ink-800 cards on the
ink-900 page. Popovers stay white. This is theme-wide, not only the Dashboard.

## Risks / Trade-offs
- [The list endpoint returns every application] → fine at MVP volume; a `limit` can come later.
- [Funnel numbers on load] → the same request as the report page; cached by key.
- [Demo history audit times] → the audit log shows the seeding time, not the backdated one; the
  case history shows the backdated times. Acceptable for synthetic demo data.

## Migration Plan
None.

## Open Questions
None.
