import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { applicationsKeys, closingFilters } from "@/features/applications/api";
import { ClosingView } from "@/features/applications/components/closing-view";
import { getClosingPage } from "@/features/applications/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";
import { paramsOf, readListView } from "@/lib/table/list-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("closing.exceptions");
  return { title: t("title") };
}

/** Closing and booking › Exceptions: prefetched with the caller's identity (ADR-002 R1). */
export default async function ClosingExceptionsPage({ searchParams }: PageProps<"/closing/exceptions">) {
  const view = readListView(paramsOf(await searchParams), closingFilters);
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "application.view"))
    await queryClient.prefetchQuery({
      queryKey: applicationsKeys.closingPage("exceptions", view),
      queryFn: () => getClosingPage("exceptions", view),
    });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ClosingView list="exceptions" />
    </HydrationBoundary>
  );
}
