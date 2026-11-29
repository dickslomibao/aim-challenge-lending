import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import { auditKeys, auditPath, toAuditPage, type AuditPageDto } from "./api";
import { AUDIT_PAGE_SIZE, type AuditFilters, type ChainStatus } from "./types";

/** Browser-side queries through the /api proxy. Same keys the page prefetches with. */
export const auditEventsQuery = (
  filters: AuditFilters,
  page = 1,
  pageSize: number = AUDIT_PAGE_SIZE,
) =>
  queryOptions({
    queryKey: auditKeys.list(filters, page, pageSize),
    queryFn: async () =>
      toAuditPage(await apiClient<AuditPageDto>(auditPath(filters, page, pageSize))),
    // Keep the page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

export const auditChainQuery = queryOptions({
  queryKey: auditKeys.chain(),
  queryFn: () => apiClient<ChainStatus>("/audit-events/verify"),
});
