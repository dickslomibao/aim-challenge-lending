import { isServer, QueryClient } from "@tanstack/react-query";

import { isApiError } from "@/lib/api/errors";

/** Browser retries: up to twice, and never for 4xx (asking again will not change the answer). */
export const browserRetry = (count: number, error: unknown) =>
  !(isApiError(error) && error.status < 500) && count < 2;

/**
 * Shared defaults: data counts as fresh for 30s (so hydrated server data is not refetched at
 * once). The server never retries, so a page whose API call fails renders at once and the
 * browser query retries and shows its error state; the browser retries as `browserRetry` says.
 */
export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: isServer ? false : browserRetry,
      },
    },
  });
}
