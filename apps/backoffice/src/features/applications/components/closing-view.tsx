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

import { PageHeader } from "@/components/page-header";
import { usePeso } from "@/lib/money/format";
import { compareAmounts } from "@/lib/money/money";
import { useCan, useSession } from "@/lib/session/provider";

import { closingQuery } from "../queries";
import type { ApplicationSummary, ClosingList } from "../types";
import { LoadError, NoAccess } from "./access-states";
import { shownTerms } from "../types";
import { RevealAccount } from "./step-parts";
import { StatusBadge } from "./status-badge";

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
  const rows = useQuery(closingQuery(list));
  const columns = useColumns(list);

  if (rows.isError) return <LoadError onRetry={() => rows.refetch()} />;
  if (!rows.data) return <Skeleton className="h-64 w-full" aria-busy />;
  if (!rows.data.length)
    return (
      <p className="rounded-xl border bg-card shadow-xs px-6 py-14 text-center text-sm text-muted-foreground">
        {t("empty")}
      </p>
    );
  return <ClosingTable rows={rows.data} columns={columns} />;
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

function ClosingTable({ rows, columns }: { rows: ApplicationSummary[]; columns: Column[] }) {
  const t = useTranslations("closing");
  const ta = useTranslations("applications");
  const router = useRouter();
  return (
    <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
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
    </div>
  );
}
