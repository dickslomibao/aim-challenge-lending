import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { DashboardView } from "@/features/dashboard/components/dashboard-view";
import { prefetchDashboard } from "@/features/dashboard/data";
import { makeQueryClient } from "@/lib/query/client";
import { getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

/**
 * The Dashboard, every user's home page (spec "dashboard"): prefetches only the widgets this user
 * sees, with their identity (ADR-002 R1), then renders the view.
 */
export default async function DashboardPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  await prefetchDashboard(queryClient, session);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardView />
    </HydrationBoundary>
  );
}
