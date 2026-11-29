"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect } from "react";
import { PlusIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { DataTablePagination } from "@/components/data-table-pagination";
import { PageHeader } from "@/components/page-header";
import { productsQuery } from "@/features/products/queries";
import {
  ALL,
  DateRangeFilter,
  EmptyRow,
  FilterSelect,
  NoMatchesRow,
  TableToolbar,
} from "@/components/table-toolbar";
import { usePeso } from "@/lib/money/format";
import { useCan } from "@/lib/session/provider";
import { useListParams } from "@/lib/table/use-list-params";

import { applicationFilters, type ApplicationsPageDto } from "../api";
import { applicationsPageQuery } from "../queries";
import { LoadError, NoAccess } from "./access-states";
import { useNewApplication } from "./new-application-provider";
import { applicationStatuses, shownTerms } from "../types";
import { StatusBadge, statusColor } from "./status-badge";

/**
 * My work › Applications: newest first; each row opens the application. New application opens
 * the shell's shared side sheet; `openNew` opens it on arrival (`/applications?new=1`).
 */
export function ApplicationsView({ openNew = false }: { openNew?: boolean }) {
  const t = useTranslations("applications");
  const canView = useCan("application.view");
  const openNewApplication = useNewApplication();
  const router = useRouter();
  // Old links (/applications/new → ?new=1): open the shared sheet once, then drop that parameter
  // only, keeping the list's view in the URL.
  const searchParams = useSearchParams();
  useEffect(() => {
    if (!openNew || !openNewApplication) return;
    openNewApplication();
    const rest = new URLSearchParams(searchParams.toString());
    rest.delete("new");
    router.replace(rest.size ? `/applications?${rest.toString()}` : "/applications");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening, with the params then
  }, [openNew, openNewApplication, router]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          openNewApplication ? (
            <Button onClick={openNewApplication}>
              <PlusIcon aria-hidden />
              {t("new")}
            </Button>
          ) : null
        }
      />
      {canView ? <ApplicationsContent /> : <NoAccess />}
    </div>
  );
}

function ApplicationsContent() {
  // The view (search, filters, dates, page) lives in the URL; the server pages and filters.
  const list = useListParams(applicationFilters);
  const page = useQuery(applicationsPageQuery(list.view));

  if (page.isError) return <LoadError onRetry={() => page.refetch()} />;
  if (!page.data) return <Skeleton className="h-64 w-full" aria-busy />;
  // The table, search and pagination show even when there are no applications yet.
  return <ApplicationsTable data={page.data} list={list} />;
}

function ApplicationsTable({
  data,
  list,
}: {
  data: ApplicationsPageDto;
  list: ReturnType<typeof useListParams<(typeof applicationFilters)[number]>>;
}) {
  const t = useTranslations("applications");
  const peso = usePeso();
  const format = useFormatter();
  const router = useRouter();
  const { view } = list;
  // Product names for the filter (users who can read products).
  const products = useQuery({ ...productsQuery, enabled: useCan("products.view") });
  const applications = data.items;

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <TableToolbar
        search={list.search}
        onSearchChange={list.setSearch}
        placeholder={t("searchPlaceholder")}
        active={list.active}
        onClear={list.clear}
      >
        <FilterSelect
          label={t("columns.status")}
          value={view.status || ALL}
          onChange={(v) => list.setFilter("status", v)}
          options={applicationStatuses.map((s) => ({
            value: s,
            label: t(`status.${s}`),
            dot: statusColor(s),
          }))}
        />
        {products.data ? (
          <FilterSelect
            label={t("columns.product")}
            value={view.product || ALL}
            onChange={(v) => list.setFilter("product", v)}
            options={products.data.map((p) => ({ value: p.code, label: p.name }))}
          />
        ) : null}
        <DateRangeFilter
          from={view.from}
          to={view.to}
          onChange={(range) => list.setFilters(range)}
        />
      </TableToolbar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">{t("columns.reference")}</TableHead>
            <TableHead>{t("columns.applicant")}</TableHead>
            <TableHead>{t("columns.product")}</TableHead>
            <TableHead className="text-right">{t("columns.amount")}</TableHead>
            <TableHead className="text-right">{t("columns.tenor")}</TableHead>
            <TableHead>{t("columns.status")}</TableHead>
            <TableHead className="pr-5">{t("columns.submitted")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {applications.length === 0 ? (
            list.active ? (
              <NoMatchesRow colSpan={7} onClear={list.clear} />
            ) : (
              <EmptyRow colSpan={7}>{t("empty")}</EmptyRow>
            )
          ) : null}
          {applications.map((a) => (
            <TableRow
              key={a.id}
              data-testid={`application-row-${a.reference}`}
              // The whole row opens the application; the reference stays a real link for keyboards.
              onClick={() => router.push(`/applications/${a.id}`)}
              className="cursor-pointer"
            >
              <TableCell className="pl-5">
                <Link
                  href={`/applications/${a.id}`}
                  aria-label={t("viewLabel", { reference: a.reference })}
                  onClick={(event) => event.stopPropagation()}
                  className="font-mono text-sm font-medium underline-offset-4 focus-visible:underline"
                >
                  {a.reference}
                </Link>
              </TableCell>
              <TableCell className="font-medium">{a.applicant.name}</TableCell>
              <TableCell>{a.product.name}</TableCell>
              <TableCell className="text-right tabular-nums">
                {peso(shownTerms(a).amount)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {t("tenorMonths", { months: shownTerms(a).tenorMonths })}
              </TableCell>
              <TableCell>
                <StatusBadge status={a.status} />
              </TableCell>
              <TableCell className="pr-5 text-sm text-muted-foreground tabular-nums">
                {format.dateTime(new Date(a.createdAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Manila",
                })}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <DataTablePagination
        page={view.page}
        pageSize={view.pageSize}
        total={data.total}
        onPageChange={list.setPage}
        onPageSizeChange={list.setPageSize}
      />
    </div>
  );
}
