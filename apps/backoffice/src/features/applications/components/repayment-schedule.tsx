"use client";

import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";
import { cn } from "@whitebank/ui/lib/utils";

import { isApiError } from "@/lib/api/errors";
import { usePesoCents } from "@/lib/money/format";

import { scheduleQuery } from "../queries";
import type { Instalment } from "../types";
import { useWhen } from "./step-parts";

/**
 * Repayment schedule tab (spec "Repayment schedule tab"): read live from core when the tab opens,
 * with the check against the signed terms; a core outage says so and offers Try again.
 */
export function RepaymentScheduleTab({ applicationId }: { applicationId: string }) {
  const t = useTranslations("applications.detail.schedule");
  const schedule = useQuery(scheduleQuery(applicationId));
  // Centavos always shown: the instalments must visibly add up to the signed totals.
  const peso = usePesoCents();
  const when = useWhen();
  const format = useFormatter();
  // Due dates are calendar days: shown as such, never shifted by a time zone.
  const day = (iso: string) =>
    format.dateTime(new Date(`${iso}T12:00:00Z`), { dateStyle: "medium", timeZone: "UTC" });

  const panel = (body: ReactNode, source?: string) => (
    <section
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
      aria-label={t("title")}
      data-testid="schedule"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-semibold">{t("title")}</h2>
        {source ? <span className="text-xs text-muted-foreground">{source}</span> : null}
      </div>
      {body}
    </section>
  );

  if (schedule.isError) {
    const unavailable = isApiError(schedule.error) && schedule.error.code === "core_unavailable";
    return panel(
      <div
        role="alert"
        className="flex flex-col items-start gap-3 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning"
        data-testid="schedule-unavailable"
      >
        <p className="flex items-start gap-2">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {unavailable ? t("unavailable") : t("loadError")}
        </p>
        <Button variant="outline" size="sm" onClick={() => schedule.refetch()}>
          {t("retry")}
        </Button>
      </div>,
    );
  }
  if (!schedule.data) return panel(<Skeleton className="h-64 w-full" aria-busy />);

  const s = schedule.data;
  const rows = s.instalments;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const rounded = !!first && !!last && last.principal !== first.principal;

  return panel(
    <>
      <div
        className={cn(
          "flex items-start gap-2 rounded-lg px-4 py-3 text-sm",
          s.reconciled ? "bg-success-soft text-success" : "bg-destructive/10 text-destructive",
        )}
        data-testid="schedule-reconciliation"
      >
        {s.reconciled ? (
          <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        ) : (
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        )}
        <p className="text-foreground">
          <strong className={s.reconciled ? "text-success" : "text-destructive"}>
            {s.reconciled ? t("reconciled") : t("notReconciled")}
          </strong>{" "}
          {first
            ? t("equation", {
                count: rows.length,
                payment: peso(first.payment),
                total: peso(s.totals.payment),
                principal: peso(s.totals.principal),
                interest: peso(s.totals.interest),
              })
            : null}
        </p>
      </div>
      {first && last ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
          <span>
            {t("span", { count: rows.length, first: day(first.dueDate), last: day(last.dueDate) })}
          </span>
          <span>
            {rounded
              ? t("rounding", {
                  number: last.number,
                  principal: peso(last.principal),
                  interest: peso(last.interest),
                })
              : t("even", { principal: peso(first.principal), interest: peso(first.interest) })}
          </span>
        </div>
      ) : null}
      <div className="max-h-[28rem] overflow-auto rounded-lg border">
        <Table data-testid="schedule-table">
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead className="pl-4">{t("columns.number")}</TableHead>
              <TableHead>{t("columns.due")}</TableHead>
              <TableHead className="text-right">{t("columns.payment")}</TableHead>
              <TableHead className="text-right">{t("columns.principal")}</TableHead>
              <TableHead className="text-right">{t("columns.interest")}</TableHead>
              <TableHead className="pr-4 text-right">{t("columns.balance")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r: Instalment) => {
              const isRounding = rounded && r.number === last?.number;
              return (
                <TableRow
                  key={r.number}
                  data-testid={`instalment-${r.number}`}
                  className={cn("tabular-nums", isRounding && "bg-brand-accent/10")}
                >
                  <TableCell className="pl-4 font-mono text-xs text-muted-foreground">
                    {r.number}
                  </TableCell>
                  <TableCell>
                    {day(r.dueDate)}
                    {isRounding ? (
                      <span className="ml-2 text-xs font-medium text-brand-accent">
                        {t("roundingTag")}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">{peso(r.payment)}</TableCell>
                  <TableCell className="text-right">{peso(r.principal)}</TableCell>
                  <TableCell className="text-right">{peso(r.interest)}</TableCell>
                  <TableCell className="pr-4 text-right">{peso(r.balance)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
          <TableFooter className="sticky bottom-0 bg-card">
            <TableRow className="font-semibold tabular-nums" data-testid="schedule-totals">
              <TableCell className="pl-4" colSpan={2}>
                {t("total")}
              </TableCell>
              <TableCell className="text-right">{peso(s.totals.payment)}</TableCell>
              <TableCell className="text-right">{peso(s.totals.principal)}</TableCell>
              <TableCell className="text-right">{peso(s.totals.interest)}</TableCell>
              <TableCell className="pr-4" />
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </>,
    t("source", { account: s.accountNumber, at: when(s.readAt) }),
  );
}
