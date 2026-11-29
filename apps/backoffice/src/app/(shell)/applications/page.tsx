import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { applicationsKeys } from "@/features/applications/api";
import { ApplicationsView } from "@/features/applications/components/applications-view";
import { getApplicants, getApplications } from "@/features/applications/data";
import { productsKeys } from "@/features/products/api";
import { getProducts } from "@/features/products/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("applications");
  return { title: t("title") };
}

type Props = { searchParams: Promise<{ new?: string }> };

/**
 * Prefetches with the caller's identity (ADR-002 R1): the list for application.view, and the
 * applicants and products the New application sheet needs for application.create.
 */
export default async function ApplicationsPage({ searchParams }: Props) {
  const { new: openNew } = await searchParams;
  const session = await getSession();
  const queryClient = makeQueryClient();
  await Promise.all([
    can(session, "application.view")
      ? queryClient.prefetchQuery({ queryKey: applicationsKeys.list(), queryFn: getApplications })
      : null,
    can(session, "application.create")
      ? Promise.all([
          queryClient.prefetchQuery({
            queryKey: applicationsKeys.applicants(),
            queryFn: getApplicants,
          }),
          queryClient.prefetchQuery({ queryKey: productsKeys.list(), queryFn: getProducts }),
        ])
      : null,
  ]);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ApplicationsView openNew={openNew === "1"} />
    </HydrationBoundary>
  );
}
