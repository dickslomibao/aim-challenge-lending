import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { auditFilterKeys, auditFiltersOf, auditKeys } from "@/features/audit/api";
import { AuditLogView } from "@/features/audit/components/audit-log-view";
import { getAuditPage, getChainStatus } from "@/features/audit/data";
import { AUDIT_PAGE_SIZE } from "@/features/audit/types";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";
import { paramsOf, readListView } from "@/lib/table/list-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("audit");
  return { title: t("title") };
}

/**
 * Compliance › Audit log. Prefetches the first page and the chain status with the caller's
 * identity (ADR-002 R1), only for callers with audit.view; the view shows "no access" otherwise.
 */
export default async function AuditLogPage({ searchParams }: PageProps<"/compliance/audit-log">) {
  const view = readListView(paramsOf(await searchParams), auditFilterKeys, {
    pageSize: AUDIT_PAGE_SIZE,
  });
  const filters = auditFiltersOf(view);
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "audit.view"))
    await Promise.all([
      queryClient.prefetchQuery({
        queryKey: auditKeys.list(filters, view.page, view.pageSize),
        queryFn: () => getAuditPage(filters, view.page, view.pageSize),
      }),
      queryClient.prefetchQuery({ queryKey: auditKeys.chain(), queryFn: getChainStatus }),
    ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AuditLogView />
    </HydrationBoundary>
  );
}
