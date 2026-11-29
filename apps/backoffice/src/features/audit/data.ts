import "server-only";

import { apiFetch } from "@/lib/api/server";

import { auditPath, toAuditPage, type AuditPageDto } from "./api";
import { noFilters, type AuditPage, type ChainStatus } from "./types";

/** Server-side loaders the page prefetches with (ADR-002 R1). */
export async function getFirstAuditPage(): Promise<AuditPage> {
  return toAuditPage(await apiFetch<AuditPageDto>(auditPath(noFilters, null)));
}

export async function getChainStatus(): Promise<ChainStatus> {
  return apiFetch<ChainStatus>("/audit-events/verify");
}
