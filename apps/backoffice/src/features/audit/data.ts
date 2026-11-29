import "server-only";

import { apiFetch } from "@/lib/api/server";

import { auditPath, toAuditPage, type AuditPageDto } from "./api";
import {
  AUDIT_PAGE_SIZE,
  noFilters,
  type AuditFilters,
  type AuditPage,
  type ChainStatus,
} from "./types";

/** Server-side loaders the page prefetches with (ADR-002 R1). */
export async function getFirstAuditPage(): Promise<AuditPage> {
  return getAuditPage(noFilters, 1, AUDIT_PAGE_SIZE);
}

/** One page of the audit log for the filters (the page's prefetch of the URL's view). */
export async function getAuditPage(
  filters: AuditFilters,
  page: number,
  pageSize: number,
): Promise<AuditPage> {
  return toAuditPage(await apiFetch<AuditPageDto>(auditPath(filters, page, pageSize)));
}

export async function getChainStatus(): Promise<ChainStatus> {
  return apiFetch<ChainStatus>("/audit-events/verify");
}
