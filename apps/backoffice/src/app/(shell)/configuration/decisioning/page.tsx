import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { decisioningKeys } from "@/features/decisioning/api";
import { DecisioningView } from "@/features/decisioning/components/decisioning-view";
import { getDecisioningConfig } from "@/features/decisioning/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("decisioning");
  return { title: t("title") };
}

/** Prefetches with the caller's identity when they hold decisioning.view, then hydrates (ADR-002 R1). */
export default async function DecisioningPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "decisioning.view"))
    await queryClient.prefetchQuery({
      queryKey: decisioningKeys.config(),
      queryFn: getDecisioningConfig,
    });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DecisioningView />
    </HydrationBoundary>
  );
}
