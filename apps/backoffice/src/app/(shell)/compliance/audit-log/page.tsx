import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { auditKeys } from "@/features/audit/api";
import { AuditLogView } from "@/features/audit/components/audit-log-view";
import { getChainStatus, getFirstAuditPage } from "@/features/audit/data";
import { noFilters, type AuditPage } from "@/features/audit/types";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("audit");
  return { title: t("title") };
}

/**
 * Compliance › Audit log. Prefetches the first page and the chain status with the caller's
 * identity (ADR-002 R1), only for callers with audit.view; the view shows "no access" otherwise.
 */
export default async function AuditLogPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "audit.view"))
    await Promise.all([
      queryClient.prefetchInfiniteQuery({
        queryKey: auditKeys.list(noFilters),
        queryFn: getFirstAuditPage,
        initialPageParam: null as number | null,
        getNextPageParam: (last: AuditPage) => last.nextBefore,
      }),
      queryClient.prefetchQuery({ queryKey: auditKeys.chain(), queryFn: getChainStatus }),
    ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AuditLogView />
    </HydrationBoundary>
  );
}
