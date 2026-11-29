"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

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
import {
  ALL,
  DateRangeFilter,
  EmptyRow,
  FilterSelect,
  NoMatchesRow,
  TableToolbar,
} from "@/components/table-toolbar";
import { usePeso } from "@/lib/money/format";
import { compareAmounts } from "@/lib/money/money";
import { useCan, useSession } from "@/lib/session/provider";
import { useListParams } from "@/lib/table/use-list-params";

import { closingFilters, type ApplicationsPageDto } from "../api";
import { closingPageQuery } from "../queries";
import type { ApplicationSummary, ClosingList } from "../types";
import { LoadError, NoAccess } from "./access-states";
import { closingLists, shownTerms } from "../types";
import { RevealAccount } from "./step-parts";
import { StatusBadge, statusColor } from "./status-badge";

type Column = {
  key: string;
  label: string;
  cell: (a: ApplicationSummary) => ReactNode;
  end?: boolean;
};

/**
 * Closing and booking: loan operations' work lists (PRD 6.5). Each row opens the application,
 * where the Next step panel holds the action; these pages only list what needs attention.
 */
export function ClosingView({ list }: { list: ClosingList }) {
  const t = useTranslations(`closing.${list}`);
  const canView = useCan("application.view");
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title={t("title")} description={t("description")} />
      {canView ? <ClosingContent list={list} /> : <NoAccess />}
    </div>
  );
}

function ClosingContent({ list }: { list: ClosingList }) {
  const t = useTranslations(`closing.${list}`);
  // The view (search, filters, dates, page) lives in the URL; the server pages and filters.
  const params = useListParams(closingFilters);
  const page = useQuery(closingPageQuery(list, params.view));
  const columns = useColumns(list);

  if (page.isError) return <LoadError onRetry={() => page.refetch()} />;
  if (!page.data) return <Skeleton className="h-64 w-full" aria-busy />;
  // The table, search and pagination show even when the list is empty.
  return (
    <ClosingTable
      data={page.data}
      params={params}
      columns={columns}
      list={list}
      empty={t("empty")}
    />
  );
}

function useColumns(list: ClosingList): Column[] {
  const t = useTranslations("closing");
  const ta = useTranslations("applications");
  const peso = usePeso();
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila",
    });

  const applicant: Column = {
    key: "applicant",
    label: t("columns.applicant"),
    cell: (a) => <span className="font-medium">{a.applicant.name}</span>,
  };
  const amount: Column = {
    key: "amount",
    label: t("columns.amount"),
    cell: (a) => peso(shownTerms(a).amount),
    end: true,
  };

  const to = useTranslations("applications.outcomes");
  const limit = useSession()?.authorityLimit ?? null;

  if (list === "queues")
    return [
      applicant,
      amount,
      {
        key: "tenor",
        label: t("columns.tenor"),
        cell: (a) => ta("tenorMonths", { months: shownTerms(a).tenorMonths }),
        end: true,
      },
      {
        key: "submitted",
        label: t("columns.submitted"),
        cell: (a) => when(a.createdAt),
      },
    ];
  if (list === "approvals")
    return [
      applicant,
      amount,
      {
        key: "recommended",
        label: t("columns.recommended"),
        cell: (a) =>
          a.recommendation?.amount
            ? peso(a.recommendation.amount)
            : a.recommendation
              ? to(a.recommendation.outcome)
              : "—",
        end: true,
      },
      {
        key: "recommendedBy",
        label: t("columns.recommendedBy"),
        cell: (a) => a.recommendation?.by ?? "—",
      },
      {
        key: "withinLimit",
        label: t("columns.withinLimit"),
        cell: (a) => {
          const r = a.recommendation;
          // The recommended amount, or the requested amount for a decline (as the API).
          if (limit === null) return t("limit.none");
          return compareAmounts(r?.amount ?? a.amount, limit) > 0
            ? t("limit.above")
            : t("limit.within");
        },
      },
    ];
  if (list === "booking")
    return [
      applicant,
      amount,
      {
        key: "tenor",
        label: t("columns.tenor"),
        cell: (a) => ta("tenorMonths", { months: shownTerms(a).tenorMonths }),
        end: true,
      },
      { key: "status", label: t("columns.status"), cell: (a) => <StatusBadge status={a.status} /> },
      {
        key: "next",
        label: t("columns.next"),
        cell: (a) =>
          a.status === "signed"
            ? t("next.request")
            : t("next.release", { name: a.booking?.requestedBy ?? "" }),
      },
    ];
  if (list === "disbursements")
    return [
      applicant,
      amount,
      {
        key: "account",
        label: t("columns.loanAccount"),
        cell: (a) => <span className="font-mono text-sm">{a.booking?.coreAccountNumber}</span>,
      },
      {
        key: "reference",
        label: t("columns.disbursement"),
        cell: (a) => <span className="font-mono text-sm">{a.booking?.disbursementReference}</span>,
      },
      {
        key: "to",
        label: t("columns.toAccount"),
        cell: (a) =>
          a.booking?.disbursementAccount ? (
            <RevealAccount account={a.booking.disbursementAccount} />
          ) : null,
      },
      {
        key: "bookedAt",
        label: t("columns.bookedAt"),
        cell: (a) => (a.booking?.bookedAt ? when(a.booking.bookedAt) : "—"),
      },
    ];
  return [
    applicant,
    amount,
    {
      key: "reason",
      label: t("columns.reason"),
      cell: (a) => t(`reason.${a.booking?.failureReason ?? "outage"}`),
    },
    {
      key: "step",
      label: t("columns.step"),
      // An account number means core opened the account and the disbursement failed.
      cell: (a) => (a.booking?.coreAccountNumber ? t("step.disbursement") : t("step.account")),
    },
    {
      key: "people",
      label: t("columns.people"),
      cell: (a) =>
        t("people", { maker: a.booking?.requestedBy ?? "", checker: a.booking?.checkedBy ?? "—" }),
    },
  ];
}

function ClosingTable({
  data,
  params,
  columns,
  list,
  empty,
}: {
  data: ApplicationsPageDto;
  params: ReturnType<typeof useListParams<(typeof closingFilters)[number]>>;
  columns: Column[];
  list: ClosingList;
  /** The list's own "nothing here" message, shown when it has no cases at all. */
  empty: string;
}) {
  const t = useTranslations("closing");
  const ta = useTranslations("applications");
  const router = useRouter();
  const limit = useSession()?.authorityLimit ?? null;
  const { view } = params;
  // Status only where the list holds more than one; the limit filter on Approvals, for approvers
  // with a limit (the server compares with the caller's current limit).
  const statuses: readonly string[] = closingLists[list];
  const limitFilter = list === "approvals" && limit !== null;
  const rows = data.items;
  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
      <TableToolbar
        search={params.search}
        onSearchChange={params.setSearch}
        placeholder={ta("searchPlaceholder")}
        active={params.active}
        onClear={params.clear}
      >
        {statuses.length > 1 ? (
          <FilterSelect
            label={ta("columns.status")}
            value={view.status || ALL}
            onChange={(v) => params.setFilter("status", v)}
            options={statuses.map((s) => ({
              value: s,
              label: ta(`status.${s as "signed"}`),
              dot: statusColor(s as "signed"),
            }))}
          />
        ) : null}
        {limitFilter ? (
          <FilterSelect
            label={t("columns.withinLimit")}
            value={view.limit || ALL}
            onChange={(v) => params.setFilter("limit", v)}
            options={[
              { value: "within", label: t("limit.within") },
              { value: "above", label: t("limit.above") },
            ]}
          />
        ) : null}
        <DateRangeFilter
          from={view.from}
          to={view.to}
          onChange={(range) => params.setFilters(range)}
        />
      </TableToolbar>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">{t("columns.reference")}</TableHead>
            {columns.map((c, i) => (
              <TableHead
                key={c.key}
                className={[c.end ? "text-right" : "", i === columns.length - 1 ? "pr-5" : ""].join(
                  " ",
                )}
              >
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            params.active ? (
              <NoMatchesRow colSpan={columns.length + 1} onClear={params.clear} />
            ) : (
              <EmptyRow colSpan={columns.length + 1}>{empty}</EmptyRow>
            )
          ) : null}
          {rows.map((a) => (
            <TableRow
              key={a.id}
              data-testid={`closing-row-${a.reference}`}
              // The whole row opens the application; the reference stays a real link for keyboards.
              onClick={() => router.push(`/applications/${a.id}`)}
              className="cursor-pointer"
            >
              <TableCell className="pl-5">
                <Link
                  href={`/applications/${a.id}`}
                  aria-label={ta("viewLabel", { reference: a.reference })}
                  onClick={(event) => event.stopPropagation()}
                  className="font-mono text-sm font-medium underline-offset-4 focus-visible:underline"
                >
                  {a.reference}
                </Link>
              </TableCell>
              {columns.map((c, i) => (
                <TableCell
                  key={c.key}
                  className={[
                    c.end ? "text-right tabular-nums" : "",
                    i === columns.length - 1 ? "pr-5" : "",
                  ].join(" ")}
                >
                  {c.cell(a)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <DataTablePagination
        page={view.page}
        pageSize={view.pageSize}
        total={data.total}
        onPageChange={params.setPage}
        onPageSizeChange={params.setPageSize}
      />
    </div>
  );
}
