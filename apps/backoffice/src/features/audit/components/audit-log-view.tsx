"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { LockIcon, ShieldAlertIcon, ShieldCheckIcon } from "lucide-react";

import { Badge } from "@whitebank/ui/components/badge";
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

import { DatePicker } from "@/components/date-picker";
import { DataTablePagination } from "@/components/data-table-pagination";
import { PageHeader } from "@/components/page-header";
import { ALL, FilterSelect, NoMatchesRow, TableToolbar } from "@/components/table-toolbar";
import { RevealAccount, useWhen } from "@/features/applications/components/step-parts";
import { usePeso } from "@/lib/money/format";
import { useCan } from "@/lib/session/provider";
import { useListParams } from "@/lib/table/use-list-params";

import { auditFilterKeys, auditFiltersOf } from "../api";
import { auditChainQuery, auditEventsQuery } from "../queries";
import { AUDIT_PAGE_SIZE, auditCategories, type AuditEvent } from "../types";

/**
 * A translator for keys built at run time (action names, field names, enum values), checked
 * with `has` before use; a key a newer API adds falls back to its raw text.
 */
type Lookup = {
  (key: string, values?: Record<string, string | number>): string;
  has(key: string): boolean;
};
const lookup = (t: unknown) => t as Lookup;
const MONEY = new Set(["amount", "limit", "monthlyPayment", "verifiedMonthlyIncome"]);
const ACCOUNT = new Set(["disbursementAccount"]);

/**
 * Compliance › Audit log (spec "Audit log page"): every user, system and configuration action,
 * newest first, with search, category and date filters inside the table card, pages read from the
 * server with the pagination bar, and the chain status.
 */
export function AuditLogView() {
  const t = useTranslations("audit");
  const canView = useCan("audit.view");
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={canView ? <ChainChip /> : null}
      />
      {canView ? <AuditContent /> : <NoAuditAccess />}
    </div>
  );
}

function NoAuditAccess() {
  const t = useTranslations("audit.noAccess");
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
    >
      <LockIcon className="size-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{t("title")}</p>
      <p className="text-sm text-muted-foreground">{t("description")}</p>
    </div>
  );
}

/** "Chain verified · N events" or "Chain broken at #N", from GET /audit-events/verify. */
function ChainChip() {
  const t = useTranslations("audit.chain");
  const chain = useQuery(auditChainQuery);
  if (!chain.data) return <Skeleton className="h-7 w-44" aria-busy />;
  return chain.data.intact ? (
    <Badge
      variant="secondary"
      className="h-7 gap-1.5 bg-success-soft px-3 text-sm text-success"
      data-testid="audit-chain"
    >
      <ShieldCheckIcon aria-hidden />
      {t("verified", { count: chain.data.count })}
    </Badge>
  ) : (
    <Badge
      variant="secondary"
      className="h-7 gap-1.5 bg-destructive/10 px-3 text-sm text-destructive"
      data-testid="audit-chain"
    >
      <ShieldAlertIcon aria-hidden />
      {t("broken", { seq: chain.data.brokenAt ?? 0 })}
    </Badge>
  );
}

function AuditContent() {
  const t = useTranslations("audit");
  // Search, category, dates and page live in the URL; the server pages and filters.
  const params = useListParams(auditFilterKeys, { pageSize: AUDIT_PAGE_SIZE });
  const { view } = params;
  const filters = auditFiltersOf(view);
  const log = useQuery(auditEventsQuery(filters, view.page, view.pageSize));
  const events = log.data?.events ?? [];

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <TableToolbar
        search={params.search}
        onSearchChange={params.setSearch}
        placeholder={t("filters.searchPlaceholder")}
        active={params.active}
        onClear={params.clear}
      >
        <FilterSelect
          label={t("filters.category")}
          value={view.category || ALL}
          onChange={(v) => params.setFilter("category", v)}
          options={auditCategories.map((c) => ({ value: c, label: t(`categories.${c}`) }))}
        />
        <DatePicker
          className="w-full sm:w-40"
          label={t("filters.from")}
          placeholder={t("filters.fromPlaceholder")}
          value={view.from}
          max={view.to || undefined}
          onChange={(from) => params.setFilter("from", from)}
        />
        <DatePicker
          className="w-full sm:w-40"
          label={t("filters.to")}
          placeholder={t("filters.toPlaceholder")}
          value={view.to}
          min={view.from || undefined}
          onChange={(to) => params.setFilter("to", to)}
        />
      </TableToolbar>

      {log.isError ? (
        <div role="alert" className="flex flex-col items-center gap-2 px-6 py-14 text-center">
          <p className="font-medium">{t("loadError.title")}</p>
          <Button variant="outline" size="sm" onClick={() => log.refetch()}>
            {t("loadError.retry")}
          </Button>
        </div>
      ) : !log.data ? (
        <Skeleton className="m-5 h-64" aria-busy />
      ) : (
        <>
          <Table data-testid="audit-table">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{t("columns.when")}</TableHead>
                <TableHead>{t("columns.who")}</TableHead>
                <TableHead>{t("columns.action")}</TableHead>
                <TableHead>{t("columns.record")}</TableHead>
                <TableHead className="pr-5">{t("columns.details")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 ? (
                params.active ? (
                  <NoMatchesRow colSpan={5} onClear={params.clear} />
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      {t("empty")}
                    </TableCell>
                  </TableRow>
                )
              ) : null}
              {events.map((e) => (
                <EventRow key={e.seq} event={e} />
              ))}
            </TableBody>
          </Table>
          <DataTablePagination
            page={view.page}
            pageSize={view.pageSize}
            total={log.data.total}
            onPageChange={params.setPage}
            onPageSizeChange={params.setPageSize}
          />
        </>
      )}
    </div>
  );
}

function EventRow({ event: e }: { event: AuditEvent }) {
  const t = useTranslations("audit");
  const tl = lookup(t);
  // Manila time, like every other date in the app and the date filters.
  const when = useWhen();
  const actionKey = `actions.${e.action.replace(/\./g, "_")}`;
  return (
    <TableRow data-testid={`audit-row-${e.seq}`} className="align-top">
      <TableCell className="pl-5 text-sm whitespace-nowrap text-muted-foreground tabular-nums">
        {when(e.at)}
      </TableCell>
      <TableCell className="font-medium">{e.actor?.name ?? t("system")}</TableCell>
      <TableCell>
        <div className="flex flex-col gap-1">
          <Badge variant="outline" className="w-fit">
            {t(`categories.${e.category}`)}
          </Badge>
          {/* Keys are type-checked; an action from a newer API falls back to its raw name. */}
          <span className="text-sm">{tl.has(actionKey) ? tl(actionKey) : e.action}</span>
        </div>
      </TableCell>
      <TableCell>
        <Record event={e} />
      </TableCell>
      <TableCell className="pr-5">
        <Details detail={e.detail} />
      </TableCell>
    </TableRow>
  );
}

/** Application references open the case for users who may view it; plain text otherwise. */
function Record({ event: e }: { event: AuditEvent }) {
  const canOpen = useCan("application.view");
  const ts = lookup(useTranslations("simulatedServices.services"));
  if (e.entity.type === "application" && canOpen)
    return (
      <Link
        href={`/applications/${e.entity.id}`}
        className="font-mono text-sm font-medium underline-offset-4 hover:underline"
      >
        {e.entity.label}
      </Link>
    );
  if (e.entity.type === "simulated_service" && ts.has(`${e.entity.id}.name`))
    return <span className="text-sm">{ts(`${e.entity.id}.name`)}</span>;
  return (
    <span className={e.entity.type === "application" ? "font-mono text-sm" : "text-sm"}>
      {e.entity.label}
    </span>
  );
}

/** Before → after for changes; otherwise the step's simple fields. */
function Details({ detail }: { detail: Record<string, unknown> }) {
  const t = useTranslations("audit");
  const before = (detail.before ?? null) as Record<string, unknown> | null;
  const after = (detail.after ?? null) as Record<string, unknown> | null;
  const tl = lookup(t);
  const label = (key: string) => (tl.has(`fields.${key}`) ? tl(`fields.${key}`) : key);

  if (before || after) {
    const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
    return (
      <ul className="flex flex-col gap-0.5 text-sm" data-testid="audit-change">
        {keys.map((key) => (
          <li key={key}>
            <span className="text-muted-foreground">{label(key)}: </span>
            {before ? (
              <>
                <Value field={key} value={before[key]} /> →{" "}
              </>
            ) : null}
            <Value field={key} value={after?.[key]} />
          </li>
        ))}
      </ul>
    );
  }
  const simple = Object.entries(detail).filter(
    ([, v]) => (v !== null && v !== undefined && typeof v !== "object") || Array.isArray(v),
  );
  if (!simple.length) return null;
  return (
    <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
      {simple.map(([key, value]) => (
        <li key={key}>
          {label(key)}: <Value field={key} value={value} />
        </li>
      ))}
    </ul>
  );
}

/** A value in its own words: pesos, masked accounts, role, mode, status and reason names. */
function Value({ field, value }: { field: string; value: unknown }): ReactNode {
  const t = useTranslations("audit");
  const tl = lookup(t);
  const tr = lookup(useTranslations("usersRoles.roles"));
  const tm = lookup(useTranslations("simulatedServices.modes"));
  const tst = lookup(useTranslations("usersRoles.status"));
  const peso = usePeso();
  if (value === null || value === undefined || value === "") return t("none");
  if (Array.isArray(value)) return value.join(", ");
  const text = String(value);
  if (MONEY.has(field)) return peso(text);
  if (ACCOUNT.has(field)) return <RevealAccount account={text} />;
  if (field === "role" && tr.has(`${text}.name`)) return tr(`${text}.name`);
  if (field === "mode" && tm.has(text)) return tm(text);
  if (field === "status" && tst.has(text)) return tst(text);
  if (field === "reason" && tl.has(`reasons.${text}`)) return tl(`reasons.${text}`);
  return text;
}
