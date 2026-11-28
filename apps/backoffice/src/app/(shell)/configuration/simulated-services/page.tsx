import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { simulatedServicesKeys } from "@/features/simulated-services/api";
import { SimulatedServicesView } from "@/features/simulated-services/components/simulated-services-view";
import { getSimulatedServices } from "@/features/simulated-services/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulatedServices");
  return { title: t("title") };
}

/** Prefetches with the caller's identity when they hold simulators.manage, then hydrates (ADR-002 R1). */
export default async function SimulatedServicesPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "simulators.manage"))
    await queryClient.prefetchQuery({
      queryKey: simulatedServicesKeys.list(),
      queryFn: getSimulatedServices,
    });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <SimulatedServicesView />
    </HydrationBoundary>
  );
}
