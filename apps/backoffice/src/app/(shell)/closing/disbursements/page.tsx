import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { applicationsKeys } from "@/features/applications/api";
import { ClosingView } from "@/features/applications/components/closing-view";
import { getClosingList } from "@/features/applications/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("closing.disbursements");
  return { title: t("title") };
}

/** Closing and booking › Disbursements: prefetched with the caller's identity (ADR-002 R1). */
export default async function ClosingDisbursementsPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "application.view"))
    await queryClient.prefetchQuery({
      queryKey: applicationsKeys.closing("disbursements"),
      queryFn: () => getClosingList("disbursements"),
    });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ClosingView list="disbursements" />
    </HydrationBoundary>
  );
}
