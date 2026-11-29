import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { applicationFilters, applicationsKeys } from "@/features/applications/api";
import { ApplicationsView } from "@/features/applications/components/applications-view";
import { getApplicants, getApplicationsPage } from "@/features/applications/data";
import { productsKeys } from "@/features/products/api";
import { getProducts } from "@/features/products/data";
import { makeQueryClient } from "@/lib/query/client";
import { can, getSession } from "@/lib/session/server";
import { paramsOf, readListView } from "@/lib/table/list-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("applications");
  return { title: t("title") };
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * Prefetches with the caller's identity (ADR-002 R1): the page of the list the URL asks for
 * (spec "View in the URL") for application.view, and the
 * applicants and products the New application sheet needs for application.create.
 */
export default async function ApplicationsPage({ searchParams }: Props) {
  const params = await searchParams;
  const openNew = typeof params.new === "string" ? params.new : undefined;
  const view = readListView(paramsOf(params), applicationFilters);
  const session = await getSession();
  const queryClient = makeQueryClient();
  await Promise.all([
    can(session, "application.view")
      ? queryClient.prefetchQuery({
          queryKey: applicationsKeys.page(view),
          queryFn: () => getApplicationsPage(view),
        })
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
