import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { applicationsKeys } from "@/features/applications/api";
import { ApplicationDetailView } from "@/features/applications/components/application-detail-view";
import { getApplication } from "@/features/applications/data";
import { isApiError } from "@/lib/api/errors";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("applications");
  return { title: t("title") };
}

/** One application with its decision and history. An unknown id renders "not found". */
export default async function ApplicationPage({ params }: Props) {
  const { id } = await params;
  const session = await getSession();
  const queryClient = makeQueryClient();
  if (can(session, "application.view")) {
    try {
      await queryClient.fetchQuery({
        queryKey: applicationsKeys.detail(id),
        queryFn: () => getApplication(id),
      });
    } catch (error) {
      if (isApiError(error) && error.status === 404) notFound();
      // Other failures: the browser query shows its load-error state with a retry button.
    }
  }
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ApplicationDetailView id={id} />
    </HydrationBoundary>
  );
}
