"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { LockIcon, SearchIcon, ShieldAlertIcon, ShieldCheckIcon } from "lucide-react";

import { Badge } from "@whitebank/ui/components/badge";
import { Button } from "@whitebank/ui/components/button";
import { Input } from "@whitebank/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";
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
import { PageHeader } from "@/components/page-header";
import { RevealAccount, useWhen } from "@/features/applications/components/step-parts";
import { usePeso } from "@/lib/money/format";
import { useCan } from "@/lib/session/provider";

import { auditChainQuery, auditEventsQuery } from "../queries";
import {
  auditCategories,
  noFilters,
  type AuditCategory,
  type AuditEvent,
  type AuditFilters,
} from "../types";

const ALL = "all";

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
 * newest first, with search, category and date filters, "Load more", and the chain status.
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
  const [filters, setFilters] = useState<AuditFilters>(noFilters);
  const [search, setSearch] = useState("");
  const log = useInfiniteQuery(auditEventsQuery(filters));
  const events = log.data?.pages.flatMap((p) => p.events) ?? [];

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <form
          className="flex flex-1 gap-2"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters((f) => ({ ...f, q: search.trim() }));
          }}
        >
          <Input
            type="search"
            aria-label={t("filters.search")}
            placeholder={t("filters.searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button type="submit" variant="outline" aria-label={t("filters.searchAction")}>
            <SearchIcon aria-hidden />
          </Button>
        </form>
        <Select
          value={filters.category || ALL}
          onValueChange={(v) =>
            setFilters((f) => ({ ...f, category: v === ALL ? "" : (v as AuditCategory) }))
          }
        >
          <SelectTrigger className="w-full lg:w-48" aria-label={t("filters.category")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value={ALL}>{t("categories.all")}</SelectItem>
            {auditCategories.map((c) => (
              <SelectItem key={c} value={c}>
                {t(`categories.${c}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DatePicker
          className="w-full lg:w-44"
          label={t("filters.from")}
          placeholder={t("filters.fromPlaceholder")}
          value={filters.from}
          max={filters.to || undefined}
          onChange={(from) => setFilters((f) => ({ ...f, from }))}
        />
        <DatePicker
          className="w-full lg:w-44"
          label={t("filters.to")}
          placeholder={t("filters.toPlaceholder")}
          value={filters.to}
          min={filters.from || undefined}
          onChange={(to) => setFilters((f) => ({ ...f, to }))}
        />
      </div>

      {log.isError ? (
        <div
          role="alert"
          className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
        >
          <p className="font-medium">{t("loadError.title")}</p>
          <Button variant="outline" size="sm" onClick={() => log.refetch()}>
            {t("loadError.retry")}
          </Button>
        </div>
      ) : !log.data ? (
        <Skeleton className="h-64 w-full" aria-busy />
      ) : events.length === 0 ? (
        <p className="rounded-xl border bg-card shadow-xs px-6 py-14 text-center text-sm text-muted-foreground">
          {t("empty")}
        </p>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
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
              {events.map((e) => (
                <EventRow key={e.seq} event={e} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {log.hasNextPage ? (
        <Button
          variant="outline"
          className="self-center"
          disabled={log.isFetchingNextPage}
          onClick={() => log.fetchNextPage()}
        >
          {log.isFetchingNextPage ? t("loading") : t("loadMore")}
        </Button>
      ) : null}
    </>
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
