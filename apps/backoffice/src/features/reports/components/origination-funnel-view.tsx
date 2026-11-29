"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { ChevronRightIcon, InfoIcon, LockIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@whitebank/ui/components/sheet";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";
import { cn } from "@whitebank/ui/lib/utils";

import { DataTablePagination } from "@/components/data-table-pagination";
import { DatePicker } from "@/components/date-picker";
import { PageHeader } from "@/components/page-header";
import { NoMatchesRow, TableToolbar } from "@/components/table-toolbar";
import { usePeso } from "@/lib/money/format";
import { compareAmounts } from "@/lib/money/money";
import { useCan } from "@/lib/session/provider";
import { useListParams } from "@/lib/table/use-list-params";
import { matchesSearch, pageOf } from "@/lib/table/use-paged";

import { funnelQuery, stalledCasesQuery } from "../queries";
import type { OriginationFunnel, Period, StallStage, StalledCase } from "../types";

/** Whole percent for display (66.7 → 67); the API keeps one decimal. */
const pct = (rate: number | null) => (rate === null ? null : Math.round(rate));

/**
 * Reports › Origination funnel (PRD LND-RPT-001, spec "Origination funnel page"): applications
 * submitted in the period by where they are now, with the period pickers, counters, funnel and
 * value bars, approval paths, outcomes, where cases stall (with each step's cases) and the
 * by-product table.
 */
export function OriginationFunnelView({ initialPeriod }: { initialPeriod: Period }) {
  const t = useTranslations("reports.funnel");
  const canView = useCan("reports.view");
  const [period, setPeriod] = useState<Period>(initialPeriod);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          canView ? (
            <div className="flex flex-wrap gap-2">
              <DatePicker
                className="w-40"
                label={t("from")}
                placeholder={t("fromPlaceholder")}
                value={period.from}
                max={period.to}
                onChange={(from) => from && setPeriod((p) => ({ ...p, from }))}
              />
              <DatePicker
                className="w-40"
                label={t("to")}
                placeholder={t("toPlaceholder")}
                value={period.to}
                min={period.from}
                onChange={(to) => to && setPeriod((p) => ({ ...p, to }))}
              />
            </div>
          ) : null
        }
      />
      {canView ? <FunnelContent period={period} /> : <NoReportsAccess />}
    </div>
  );
}

function NoReportsAccess() {
  const t = useTranslations("reports.funnel.noAccess");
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

function FunnelContent({ period }: { period: Period }) {
  const t = useTranslations("reports.funnel");
  const funnel = useQuery(funnelQuery(period));

  if (funnel.isError)
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
      >
        <p className="font-medium">{t("loadError.title")}</p>
        <Button variant="outline" size="sm" onClick={() => funnel.refetch()}>
          {t("loadError.retry")}
        </Button>
      </div>
    );
  if (!funnel.data) return <Skeleton className="h-96 w-full" aria-busy />;
  return (
    <>
      <div
        role="note"
        className="flex items-start gap-2 rounded-lg border bg-info-soft px-4 py-3 text-sm text-info"
      >
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{t("note")}</p>
      </div>
      {funnel.data.submitted === 0 ? (
        <p
          className="rounded-xl border bg-card shadow-xs px-6 py-14 text-center text-sm text-muted-foreground"
          data-testid="funnel-empty"
        >
          {t("empty")}
        </p>
      ) : (
        <Funnel data={funnel.data} period={period} />
      )}
    </>
  );
}

function Funnel({ data: f, period }: { data: OriginationFunnel; period: Period }) {
  const t = useTranslations("reports.funnel");
  const peso = usePeso();
  const approvedPct = pct(f.approvalRate);
  const bookedPct = pct(f.bookingRate);
  const stages = [
    { key: "submitted", label: t("submitted"), count: f.submitted, bar: "bg-primary" },
    { key: "approved", label: t("approved"), count: f.approved, bar: "bg-success" },
    { key: "booked", label: t("booked"), count: f.booked, bar: "bg-brand-accent" },
  ];
  const outcomes = [
    { key: "approved", label: t("approved"), count: f.approved, dot: "bg-success" },
    { key: "declined", label: t("declined"), count: f.declined, dot: "bg-destructive" },
    { key: "inReview", label: t("inReview"), count: f.inReview, dot: "bg-warning" },
  ];

  return (
    <>
      <dl
        className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3"
        data-testid="funnel-counters"
      >
        <Counter label={t("submitted")} value={f.submitted} testId="count-submitted" />
        <Counter
          label={t("approved")}
          value={f.approved}
          hint={approvedPct === null ? undefined : t("ofSubmitted", { rate: approvedPct })}
          testId="count-approved"
        />
        <Counter
          label={t("booked")}
          value={f.booked}
          hint={[
            bookedPct === null ? null : t("ofApproved", { rate: bookedPct }),
            t("lent", { amount: peso(f.bookedValue) }),
          ]
            .filter(Boolean)
            .join(" · ")}
          testId="count-booked"
        />
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <section
          className="flex flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
          aria-label={t("funnelTitle")}
          data-testid="funnel-bars"
        >
          <h2 className="font-semibold">{t("funnelTitle")}</h2>
          <ul className="flex flex-col gap-3">
            {stages.map((s) => (
              <li key={s.key} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between text-sm">
                  <span>{s.label}</span>
                  <span className="font-medium tabular-nums">{s.count}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn("h-full rounded-full", s.bar)}
                    style={{ width: `${f.submitted ? (s.count / f.submitted) * 100 : 0}%` }}
                    aria-hidden
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="flex flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
          aria-label={t("outcomesTitle")}
          data-testid="funnel-outcomes"
        >
          <div className="space-y-1">
            <h2 className="font-semibold">{t("outcomesTitle")}</h2>
            <p className="text-xs text-muted-foreground">{t("outcomesHint")}</p>
          </div>
          <div className="flex h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
            {outcomes.map((o) => (
              <div
                key={o.key}
                className={o.dot}
                style={{ width: `${(o.count / f.submitted) * 100}%` }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-2 text-sm">
            {outcomes.map((o) => (
              <li key={o.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className={cn("size-2.5 rounded-full", o.dot)} aria-hidden />
                  {o.label}
                </span>
                <span className="font-medium tabular-nums" data-testid={`outcome-${o.key}`}>
                  {o.count}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ApprovalPaths data={f} />
        <Value data={f} />
      </div>

      <Stalls data={f} period={period} />

      <section
        className="overflow-hidden rounded-xl border bg-card shadow-xs"
        aria-label={t("byProduct")}
        data-testid="funnel-products"
      >
        <h2 className="px-5 pt-4 pb-2 font-semibold">{t("byProduct")}</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{t("columns.product")}</TableHead>
              <TableHead className="text-right">{t("columns.submitted")}</TableHead>
              <TableHead className="text-right">{t("columns.approved")}</TableHead>
              <TableHead className="text-right">{t("columns.approvalRate")}</TableHead>
              <TableHead className="text-right">{t("columns.booked")}</TableHead>
              <TableHead className="pr-5 text-right">{t("columns.bookedValue")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {f.products.map((p) => (
              <TableRow key={p.code} className="tabular-nums" data-testid={`product-${p.code}`}>
                <TableCell className="pl-5 font-medium">{p.name}</TableCell>
                <TableCell className="text-right">{p.submitted}</TableCell>
                <TableCell className="text-right">{p.approved}</TableCell>
                <TableCell className="text-right">
                  {p.approvalRate === null ? t("none") : `${pct(p.approvalRate)}%`}
                </TableCell>
                <TableCell className="text-right">{p.booked}</TableCell>
                <TableCell className="pr-5 text-right">{peso(p.bookedValue)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  );
}

function Counter({
  label,
  value,
  hint,
  testId,
}: {
  label: string;
  value: number;
  hint?: string;
  testId: string;
}) {
  return (
    <div className="flex flex-col gap-0.5 bg-card px-5 py-4" data-testid={testId}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}

function Card({
  title,
  hint,
  testId,
  aside,
  children,
}: {
  title: string;
  hint?: string;
  testId: string;
  /** Shown at the top right, beside the title (e.g. a headline rate). */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      className="flex flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
      aria-label={title}
      data-testid={testId}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-semibold">{title}</h2>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Auto-approved vs approved after review, with the straight-through rate (spec "Approval paths"). */
function ApprovalPaths({ data: f }: { data: OriginationFunnel }) {
  const t = useTranslations("reports.funnel");
  const stp = pct(f.paths.straightThroughRate);
  const parts = [
    { key: "auto", label: t("auto"), count: f.paths.auto, dot: "bg-success" },
    { key: "afterReview", label: t("afterReview"), count: f.paths.afterReview, dot: "bg-info" },
  ];
  return (
    <Card
      title={t("pathsTitle")}
      hint={t("pathsHint")}
      testId="funnel-paths"
      aside={
        stp === null ? null : (
          <span
            className="shrink-0 rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium whitespace-nowrap text-success tabular-nums"
            data-testid="straight-through"
          >
            {t("straightThrough", { rate: stp })}
          </span>
        )
      }
    >
      <ul className="flex flex-col gap-3">
        {parts.map((p) => (
          <li key={p.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between text-sm">
              <span>{p.label}</span>
              <span className="font-medium tabular-nums" data-testid={`path-${p.key}`}>
                {p.count}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", p.dot)}
                style={{ width: `${f.approved ? (p.count / f.approved) * 100 : 0}%` }}
                aria-hidden
              />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Requested → approved → booked pesos, and the counter-offer reduction (spec "Money funnel"). */
function Value({ data: f }: { data: OriginationFunnel }) {
  const t = useTranslations("reports.funnel");
  const peso = usePeso();
  // Bar widths are a display-only ratio; amounts stay decimal strings everywhere else.
  const requested = Number(f.value.requested);
  const rows = [
    { key: "requested", label: t("requested"), amount: f.value.requested, bar: "bg-primary" },
    { key: "approved", label: t("approvedValue"), amount: f.value.approved, bar: "bg-success" },
    { key: "booked", label: t("bookedValueLabel"), amount: f.value.booked, bar: "bg-brand-accent" },
  ];
  return (
    <Card title={t("moneyTitle")} hint={t("moneyHint")} testId="funnel-value">
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between text-sm">
              <span>{r.label}</span>
              <span className="font-medium tabular-nums" data-testid={`value-${r.key}`}>
                {peso(r.amount)}
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", r.bar)}
                style={{ width: `${requested ? (Number(r.amount) / requested) * 100 : 0}%` }}
                aria-hidden
              />
            </div>
          </li>
        ))}
      </ul>
      {compareAmounts(f.value.counterOfferReduction, "0") > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="value-reduction">
          {t("counterOfferReduction", { amount: peso(f.value.counterOfferReduction) })}
        </p>
      ) : null}
    </Card>
  );
}

/**
 * Open cases by the step they wait on (spec "Where cases stall"). With `application.view` each
 * step opens its list of cases; without it the steps are counts only (the list names applicants).
 */
function Stalls({ data: f, period }: { data: OriginationFunnel; period: Period }) {
  const t = useTranslations("reports.funnel");
  const canSeeCases = useCan("application.view");
  const [open, setOpen] = useState<StallStage | null>(null);
  return (
    <Card
      title={t("stallsTitle")}
      hint={canSeeCases ? t("stallsHint") : t("stallsHintCountsOnly")}
      testId="funnel-stalls"
    >
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {f.stalls.map(({ stage, count }) => {
          const label = t(`stages.${stage}`);
          const body = (
            <>
              <span>{label}</span>
              <span className="flex items-center gap-1">
                <span className="font-semibold tabular-nums">{count}</span>
                {canSeeCases && count > 0 ? (
                  <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
                ) : null}
              </span>
            </>
          );
          const box =
            "flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm";
          return (
            <li key={stage} data-testid={`stall-${stage}`}>
              {canSeeCases && count > 0 ? (
                <button
                  type="button"
                  className={cn(box, "text-left transition-colors hover:bg-muted")}
                  onClick={() => setOpen(stage)}
                >
                  {body}
                </button>
              ) : (
                <div className={cn(box, count === 0 && "text-muted-foreground")}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <Sheet open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-xl">
          {open ? (
            <>
              <SheetHeader>
                <SheetTitle>{t(`stages.${open}`)}</SheetTitle>
                <SheetDescription>{t("cases.description")}</SheetDescription>
              </SheetHeader>
              <StalledCases period={period} stage={open} />
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </Card>
  );
}

function StalledCases({ period, stage }: { period: Period; stage: StallStage }) {
  const t = useTranslations("reports.funnel.cases");
  const cases = useQuery(stalledCasesQuery(period, stage));
  if (cases.isError)
    return (
      <p role="alert" className="px-4 text-sm text-destructive">
        {t("loadError")}
      </p>
    );
  if (!cases.data) return <Skeleton className="mx-4 h-40" aria-busy />;
  if (cases.data.length === 0)
    return <p className="px-4 text-sm text-muted-foreground">{t("empty")}</p>;
  return <StalledCasesTable cases={cases.data} />;
}

/** The step's cases with search and the pagination bar (spec "data-tables"). */
function StalledCasesTable({ cases }: { cases: StalledCase[] }) {
  const t = useTranslations("reports.funnel.cases");
  const ta = useTranslations("applications");
  const peso = usePeso();
  // Search and page live in the URL (prefixed, beside the funnel's own view); at most 100 cases,
  // already loaded for the step, so they page in the browser.
  const params = useListParams([] as const, { prefix: "cases_" });
  const { view } = params;
  const filtered = cases.filter((c) => matchesSearch(view.q, c.reference, c.applicant));
  const paged = pageOf(filtered, view.page, view.pageSize);
  return (
    <div className="overflow-y-auto pb-4">
      <TableToolbar
        search={params.search}
        onSearchChange={params.setSearch}
        placeholder={ta("searchPlaceholder")}
        active={params.active}
        onClear={params.clear}
      />
      <div className="px-4">
        <Table data-testid="stalled-cases">
          <TableHeader>
            <TableRow>
              <TableHead>{t("reference")}</TableHead>
              <TableHead>{t("applicant")}</TableHead>
              <TableHead className="text-right">{t("amount")}</TableHead>
              <TableHead className="text-right">{t("waiting")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.length === 0 ? <NoMatchesRow colSpan={4} onClear={params.clear} /> : null}
            {paged.rows.map((c) => (
              <TableRow key={c.id} className="tabular-nums">
                <TableCell>
                  <Link
                    href={`/applications/${c.id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {c.reference}
                  </Link>
                </TableCell>
                <TableCell>{c.applicant}</TableCell>
                <TableCell className="text-right">{peso(c.amount)}</TableCell>
                <TableCell className="text-right">{t("days", { count: c.daysWaiting })}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <DataTablePagination
        page={paged.page}
        pageSize={view.pageSize}
        total={paged.total}
        onPageChange={params.setPage}
        onPageSizeChange={params.setPageSize}
      />
    </div>
  );
}
