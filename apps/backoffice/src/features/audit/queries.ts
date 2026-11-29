import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import { auditKeys, auditPath, toAuditPage, type AuditPageDto } from "./api";
import type { AuditFilters, ChainStatus } from "./types";

/** Browser-side queries through the /api proxy. Same keys the page prefetches with. */
export const auditEventsQuery = (filters: AuditFilters) =>
  infiniteQueryOptions({
    queryKey: auditKeys.list(filters),
    queryFn: async ({ pageParam }) =>
      toAuditPage(await apiClient<AuditPageDto>(auditPath(filters, pageParam))),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.nextBefore,
  });

export const auditChainQuery = queryOptions({
  queryKey: auditKeys.chain(),
  queryFn: () => apiClient<ChainStatus>("/audit-events/verify"),
});
