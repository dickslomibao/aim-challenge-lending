import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { applicationsKeys } from "@/features/applications/api";
import { ClosingView } from "@/features/applications/components/closing-view";
import { getClosingList } from "@/features/applications/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("closing.queues");
  return { title: t("title") };
}

/** My work › Queues: prefetched with the caller's identity (ADR-002 R1). */
export default async function WorkQueuesPage() {
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "application.view"))
    await queryClient.prefetchQuery({
      queryKey: applicationsKeys.closing("queues"),
      queryFn: () => getClosingList("queues"),
    });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ClosingView list="queues" />
    </HydrationBoundary>
  );
}
