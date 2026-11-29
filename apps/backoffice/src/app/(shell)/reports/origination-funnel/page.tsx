import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { defaultPeriod, reportsKeys } from "@/features/reports/api";
import { OriginationFunnelView } from "@/features/reports/components/origination-funnel-view";
import { getFunnel } from "@/features/reports/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("reports.funnel");
  return { title: t("title") };
}

/**
 * Reports › Origination funnel. Prefetches the default period (last 30 days) with the caller's
 * identity (ADR-002 R1), only for callers with reports.view; the view shows "no access" otherwise.
 */
export default async function OriginationFunnelPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  const period = defaultPeriod();
  if (can(session, "reports.view"))
    await queryClient.prefetchQuery({
      queryKey: reportsKeys.funnel(period),
      queryFn: () => getFunnel(period),
    });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OriginationFunnelView initialPeriod={period} />
    </HydrationBoundary>
  );
}
