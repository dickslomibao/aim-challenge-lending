# ADR-002: State management in the backoffice

Status: Accepted (2026-11-28)

## Context
The backoffice is a Next.js 16 App Router app. Server data (users, applications, queues) must
stay fresh, some screens need polling (work queues, booking retries), and every access
decision belongs to the API. We want few libraries and one obvious place for each kind of state.

## Decision
- R1: Server data is fetched through the feature's server functions (`data.ts`) and prefetched
  in the page with TanStack Query on a per-request `QueryClient`, then passed down with
  `HydrationBoundary`. No feature fetches server data in `useEffect`.
- R2: Client components read server data with `useQuery` and change it with `useMutation`.
  Queries call the same-origin proxy `/api/*`; the browser never calls the API directly.
- R3: Every mutation invalidates the queries it affects (via the feature's query-key factory).
- R4: The signed-in user and their permissions come from one `SessionProvider`, loaded on the
  server in the shell layout. Components use `useSession()` / `useCan(permission)`.
- R5: UI-only state (open panels, form input) uses `useState` or react-hook-form. Filters and
  tabs may move to URL search params when a screen needs shareable views.
- R6: No Redux, Zustand or other global client store unless a later ADR justifies it.

## Consequences
Easier: one cache with loading/error/refetch built in; polling is a query option; pages render
with data on first paint. Harder: query keys must be kept consistent (one factory per feature);
server and client fetchers must return the same shapes (shared types per feature).
