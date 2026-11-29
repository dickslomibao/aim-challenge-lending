"use client";

import { useInfiniteQuery, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ArrowRightIcon, CircleAlertIcon, ShieldCheckIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { Button } from "@whitebank/ui/components/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@whitebank/ui/components/chart";
import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "@whitebank/ui/components/chart-primitives";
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
import { cn } from "@whitebank/ui/lib/utils";

import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/features/applications/components/status-badge";
import { applicationsQuery, nextStepsQuery } from "@/features/applications/queries";
import { auditChainQuery, auditEventsQuery } from "@/features/audit/queries";
import { noFilters, type AuditEvent } from "@/features/audit/types";
import { defaultPeriod, previousPeriod } from "@/features/reports/api";
import { funnelQuery } from "@/features/reports/queries";
import { usePeso } from "@/lib/money/format";
import { simulatedServicesQuery } from "@/features/simulated-services/queries";
import { roleKeys } from "@/features/users-roles/types";
import { usersQuery } from "@/features/users-roles/queries";
import { useCan, useSession } from "@/lib/session/provider";

import { dayPart } from "../greeting";
import { manilaToday, monthPeriod, recentMonths } from "../months";
import { dailyFromList, pipeline } from "../pipeline";
import { listCount, visibleWorkSteps, type WorkStep } from "../steps";

/** Whole percent for display; the API keeps one decimal. */
const pct = (rate: number | null) => (rate === null ? null : Math.round(rate));

/**
 * The Dashboard (spec "dashboard"): a greeting, then only the widgets the user's permissions allow.
 * Each widget runs its own query with its own loading and error state; hiding is UX only.
 */
export function DashboardView() {
  const t = useTranslations("dashboard");
  const tr = useTranslations("usersRoles.roles");
  const session = useSession();
  // Refreshed every minute, so the greeting turns from morning to afternoon on an open page.
  const now = useNow({ updateInterval: 60_000 });
  const steps = visibleWorkSteps(session?.permissions ?? []);
  const canReports = useCan("reports.view");
  const canAudit = useCan("audit.view");
  const canApplications = useCan("application.view");
  const canUsers = useCan("users.view");
  const canServices = useCan("simulators.manage");
  const nothing =
    !steps.length && !canReports && !canAudit && !canApplications && !canUsers && !canServices;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t(`greeting.${dayPart(now)}`, { name: session?.name ?? "" })}
        titleAddon={
          session ? (
            <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {tr(`${session.roleKey as "tenantAdmin"}.name`)}
            </span>
          ) : null
        }
        description={t("description")}
      />
      {nothing ? (
        <div
          role="status"
          className="flex flex-col items-center gap-2 rounded-xl border bg-card px-6 py-14 text-center shadow-xs"
        >
          <p className="font-medium">{t("nothing.title")}</p>
          <p className="text-sm text-muted-foreground">{t("nothing.description")}</p>
        </div>
      ) : null}
      {/* The pipeline first: where every application is now. */}
      {canApplications ? <PipelineGlance /> : null}
      {steps.length ? <WorkWaiting steps={steps} /> : null}
      {canReports || canAudit || canUsers || canServices ? (
        // A last card left alone in its row (an odd number of cards) spans both columns.
        <div className="grid gap-6 lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2">
          {canReports ? <OriginationGlance /> : null}
          {canAudit ? <AuditStatus /> : null}
          {canUsers ? <PeopleGlance /> : null}
          {canServices ? <ServicesStatus /> : null}
          {canReports ? <OutageResilience /> : null}
        </div>
      ) : null}
      {canReports ? <DailyTrend /> : null}
      {/* A trend for those without the Origination chart (it needs reports.view). */}
      {canApplications && !canReports ? <SubmissionsChart /> : null}
      {canApplications ? <RecentApplications /> : null}
    </div>
  );
}

/** A widget frame with its own loading skeleton and error (Try again). */
function Widget<T>({
  title,
  query,
  action,
  testId,
  children,
}: {
  title: string;
  query: UseQueryResult<T>;
  action?: ReactNode;
  testId: string;
  children: (data: T) => ReactNode;
}) {
  const t = useTranslations("dashboard.loadError");
  return (
    <section
      aria-label={title}
      data-testid={testId}
      className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2 text-sm">
          <p className="text-muted-foreground">{t("title")}</p>
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : query.data === undefined ? (
        <Skeleton className="h-24 w-full" aria-busy />
      ) : (
        children(query.data)
      )}
    </section>
  );
}

/** A widget's way to its full page: a small outline button (a link underneath). */
function OpenLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm" className="shrink-0">
      <Link href={href}>
        {children}
        <ArrowRightIcon aria-hidden />
      </Link>
    </Button>
  );
}

/** One card per step the user can act on (spec "Work waiting"). */
function WorkWaiting({ steps }: { steps: WorkStep[] }) {
  const t = useTranslations("dashboard.work");
  const session = useSession();
  const counts = useQuery(nextStepsQuery);
  // Only "with an approver" reads the list (already loaded for the pipeline and recent rows).
  const list = useQuery({ ...applicationsQuery, enabled: steps.some((s) => s.count === "list") });
  const read = (step: WorkStep) =>
    step.count === "list"
      ? {
          failed: list.isError,
          count: list.data
            ? listCount(step.key, list.data, {
                name: session?.name ?? "",
                authorityLimit: session?.authorityLimit ?? null,
              })
            : undefined,
        }
      : { failed: counts.isError, count: counts.data?.[step.count] };
  return (
    <section aria-label={t("title")} className="flex flex-col gap-3">
      <h2 className="font-semibold">{t("title")}</h2>
      {/* The cards fill the row: one card full width, two in halves, three or more in thirds. */}
      <ul
        className={cn(
          "grid gap-3",
          steps.length >= 2 && "sm:grid-cols-2",
          steps.length >= 3 && "lg:grid-cols-3",
        )}
      >
        {steps.map((step) => {
          const { count, failed } = read(step);
          return (
            <li key={step.key} data-testid={`step-${step.key}`}>
              <Link
                href={step.href}
                className="group flex h-full flex-col gap-1 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:border-brand-accent/60"
              >
                <span className="flex items-center justify-between gap-2 text-sm font-medium">
                  {t(`steps.${step.key}.label`)}
                  <ArrowRightIcon
                    className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </span>
                {failed ? (
                  <span className="text-sm text-muted-foreground">—</span>
                ) : count === undefined ? (
                  <Skeleton className="h-8 w-12" aria-busy />
                ) : count > 0 ? (
                  <span className="text-3xl font-semibold tabular-nums">{count}</span>
                ) : (
                  <span className="py-1.5 text-sm text-muted-foreground">{t("nothing")}</span>
                )}
                <span className="text-xs text-muted-foreground">{t(`steps.${step.key}.hint`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Last 30 days of the funnel, growth against the 30 days before, and the daily trend (spec
 * "Origination at a glance").
 */
function OriginationGlance() {
  const t = useTranslations("dashboard.origination");
  const peso = usePeso();
  const period = defaultPeriod();
  const funnel = useQuery(funnelQuery(period));
  const before = useQuery(funnelQuery(previousPeriod(period)));
  const rate = (r: number | null) => (pct(r) === null ? t("none") : `${pct(r)}%`);
  const growth = useGrowth();
  const prev = before.data;
  return (
    <Widget
      title={t("title")}
      query={funnel}
      testId="widget-origination"
      action={<OpenLink href="/reports/origination-funnel">{t("open")}</OpenLink>}
    >
      {(f) => (
        <div className="flex flex-col gap-4">
          <dl className="grid grid-cols-2 gap-4">
            <Stat
              label={t("submitted")}
              value={String(f.submitted)}
              change={prev ? growth.percent(f.submitted, prev.submitted) : undefined}
              testId="glance-submitted"
            />
            <Stat
              label={t("approvalRate")}
              value={rate(f.approvalRate)}
              change={prev ? growth.points(f.approvalRate, prev.approvalRate) : undefined}
              testId="glance-approved"
            />
            <Stat
              label={t("straightThrough")}
              value={rate(f.paths.straightThroughRate)}
              change={
                prev
                  ? growth.points(f.paths.straightThroughRate, prev.paths.straightThroughRate)
                  : undefined
              }
              testId="glance-stp"
            />
            <Stat
              label={t("booked")}
              value={peso(f.bookedValue)}
              change={
                prev ? growth.percent(Number(f.bookedValue), Number(prev.bookedValue)) : undefined
              }
              testId="glance-booked"
            />
            <Stat label={t("inReview")} value={String(f.inReview)} testId="glance-in-review" />
            <Stat label={t("declined")} value={String(f.declined)} testId="glance-declined" />
          </dl>
          {prev ? <p className="-mt-2 text-xs text-muted-foreground">{t("vsPrevious")}</p> : null}
        </div>
      )}
    </Widget>
  );
}

type Change = { label: string; direction: "up" | "down" | "flat" };

/**
 * Growth labels: percent change for counts and money (New when the previous period had none),
 * percentage points for rates. Display only; the amounts stay decimal strings elsewhere.
 */
function useGrowth() {
  const t = useTranslations("dashboard.origination.growth");
  return {
    percent(now: number, before: number): Change | undefined {
      if (before === 0) return now > 0 ? { label: t("new"), direction: "up" } : undefined;
      const change = Math.round(((now - before) / before) * 100);
      if (change === 0) return { label: t("flat"), direction: "flat" };
      return change > 0
        ? { label: t("up", { value: change }), direction: "up" }
        : { label: t("down", { value: -change }), direction: "down" };
    },
    points(now: number | null, before: number | null): Change | undefined {
      if (now === null || before === null) return undefined;
      const change = Math.round(now - before);
      if (change === 0) return { label: t("flat"), direction: "flat" };
      return change > 0
        ? { label: t("pointsUp", { value: change }), direction: "up" }
        : { label: t("pointsDown", { value: -change }), direction: "down" };
    },
  };
}

/**
 * The funnel's daily series as its own card (spec "Daily trend"): the current month by default,
 * any of the last twelve from the picker.
 */
function DailyTrend() {
  const t = useTranslations("dashboard.origination");
  const [month, setMonth, period] = useMonth();
  const funnel = useQuery(funnelQuery(period));
  return (
    <Widget
      title={t("dailyTitle")}
      query={funnel}
      testId="widget-daily"
      action={
        <div className="flex items-center gap-2">
          <MonthPicker value={month} onChange={setMonth} />
          <OpenLink href="/reports/origination-funnel">{t("open")}</OpenLink>
        </div>
      }
    >
      {(f) => <DailyChart daily={f.daily} />}
    </Widget>
  );
}

/** The chosen month (current by default), its period, and the setter. */
function useMonth(): [string, (month: string) => void, { from: string; to: string }] {
  const today = manilaToday(useNow({ updateInterval: 60_000 }));
  const [month, setMonth] = useState(today.slice(0, 7));
  return [month, setMonth, monthPeriod(month, today)];
}

/** The current month and the eleven before it (shadcn Select). */
function MonthPicker({ value, onChange }: { value: string; onChange: (month: string) => void }) {
  const t = useTranslations("dashboard.origination");
  const format = useFormatter();
  const today = manilaToday(useNow({ updateInterval: 60_000 }));
  const name = (month: string) =>
    format.dateTime(new Date(`${month}-01T00:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="w-40" aria-label={t("month")}>
        {/* Explicit label so the server render is not blank before hydration. */}
        <SelectValue>{name(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {recentMonths(today).map((month) => (
          <SelectItem key={month} value={month}>
            {name(month)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Submitted and booked per submission day across the period (shadcn chart, recharts). */
function DailyChart({ daily }: { daily: { day: string; submitted: number; booked: number }[] }) {
  const t = useTranslations("dashboard.origination");
  const format = useFormatter();
  const config = {
    submitted: { label: t("seriesSubmitted"), color: "var(--info)" },
    booked: { label: t("seriesBooked"), color: "var(--brand-accent)" },
  } satisfies ChartConfig;
  const label = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  return (
    <figure className="flex flex-col gap-2" data-testid="glance-chart">
      <figcaption className="text-xs font-medium text-muted-foreground">
        {t("chartTitle")}
      </figcaption>
      <ChartContainer config={config} className="aspect-auto h-48 w-full">
        <AreaChart data={daily} margin={{ left: 4, right: 4, top: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tickFormatter={label}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={24} />
          <ChartTooltip
            content={<ChartTooltipContent labelFormatter={(v) => label(String(v))} />}
          />
          <Area
            dataKey="submitted"
            type="monotone"
            fill="var(--color-submitted)"
            fillOpacity={0.2}
            stroke="var(--color-submitted)"
          />
          <Area
            dataKey="booked"
            type="monotone"
            fill="var(--color-booked)"
            fillOpacity={0.3}
            stroke="var(--color-booked)"
          />
        </AreaChart>
      </ChartContainer>
    </figure>
  );
}

function Stat({
  label,
  value,
  change,
  testId,
}: {
  label: string;
  value: string;
  change?: Change;
  testId: string;
}) {
  return (
    <div className="flex flex-col gap-0.5" data-testid={testId}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        {change ? (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums",
              change.direction === "up" && "bg-success-soft text-success",
              change.direction === "down" && "bg-danger-soft text-destructive",
              change.direction === "flat" && "bg-muted text-muted-foreground",
            )}
            data-testid={`${testId}-change`}
          >
            {change.label}
          </span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * The hash chain check and the latest activity (spec "Audit trail status"): intact or where it
 * breaks, the event count, when the last event was, and the four newest events, from the audit
 * log's first page (same request and key as the log).
 */
function AuditStatus() {
  const t = useTranslations("dashboard.audit");
  const chain = useQuery(auditChainQuery);
  const events = useInfiniteQuery(auditEventsQuery(noFilters));
  const latest = events.data?.pages[0]?.events.slice(0, 4);
  const ago = useAgo();
  return (
    <Widget
      title={t("title")}
      query={chain}
      testId="widget-audit"
      action={<OpenLink href="/compliance/audit-log">{t("open")}</OpenLink>}
    >
      {(c) => (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full",
                c.intact ? "bg-success-soft text-success" : "bg-danger-soft text-destructive",
              )}
            >
              {c.intact ? (
                <ShieldCheckIcon className="size-5" aria-hidden />
              ) : (
                <CircleAlertIcon className="size-5" aria-hidden />
              )}
            </span>
            <div className="flex flex-col">
              <span className="font-medium" data-testid="audit-state">
                {c.intact ? t("intact") : t("broken", { seq: c.brokenAt ?? 0 })}
              </span>
              <span className="text-sm text-muted-foreground">
                {t("events", { count: c.count })}
                {latest?.[0] ? (
                  <span suppressHydrationWarning>
                    {" · "}
                    {t("lastEvent", { when: ago(latest[0].at) })}
                  </span>
                ) : null}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t pt-3">
            <h3 className="text-xs font-medium text-muted-foreground">{t("latest")}</h3>
            {events.isError ? (
              <p className="text-sm text-muted-foreground">—</p>
            ) : !latest ? (
              <Skeleton className="h-20 w-full" aria-busy />
            ) : latest.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noEvents")}</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm" data-testid="audit-latest">
                {latest.map((e) => (
                  <LatestEvent key={e.seq} event={e} ago={ago(e.at)} />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Widget>
  );
}

/** "2 minutes ago", refreshed every minute (the server and the browser may differ by a minute). */
function useAgo() {
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  return (at: string) => format.relativeTime(new Date(at), now);
}

/** A translator for keys built at run time (audit action names), checked with `has`. */
type Lookup = { (key: string): string; has(key: string): boolean };

function LatestEvent({ event: e, ago }: { event: AuditEvent; ago: string }) {
  const t = useTranslations("dashboard.audit");
  const ta = useTranslations("audit") as unknown as Lookup;
  const actionKey = `actions.${e.action.replace(/\./g, "_")}`;
  return (
    <li
      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3"
      data-testid="audit-latest-row"
    >
      <span className="truncate">
        <span className="font-medium">{e.actor?.name ?? t("system")}</span>
        <span className="text-muted-foreground">
          {" · "}
          {ta.has(actionKey) ? ta(actionKey) : e.action}
          {" · "}
          {e.entity.label}
        </span>
      </span>
      <span
        className="text-xs whitespace-nowrap text-muted-foreground tabular-nums"
        suppressHydrationWarning
      >
        {ago}
      </span>
    </li>
  );
}

/** Active users by role (spec "Users and roles at a glance"). */
function PeopleGlance() {
  const t = useTranslations("dashboard.people");
  const tr = useTranslations("usersRoles.roles");
  const users = useQuery(usersQuery);
  return (
    <Widget
      title={t("title")}
      query={users}
      testId="widget-people"
      action={<OpenLink href="/configuration/users-roles">{t("open")}</OpenLink>}
    >
      {(all) => {
        const active = all.filter((u) => u.status === "active");
        const inactive = all.length - active.length;
        return (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground" data-testid="people-totals">
              <span className="text-2xl font-semibold text-foreground tabular-nums">
                {t("active", { count: active.length })}
              </span>
              {" · "}
              {t("inactive", { count: inactive })}
            </p>
            <ul className="flex flex-col gap-1.5 text-sm">
              {roleKeys.map((role) => {
                const n = active.filter((u) => u.role === role).length;
                return (
                  <li
                    key={role}
                    className="flex items-center justify-between gap-3"
                    data-testid={`people-${role}`}
                  >
                    <span className={cn(n === 0 && "text-muted-foreground")}>
                      {tr(`${role}.name`)}
                    </span>
                    <span className="font-medium tabular-nums">{n}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      }}
    </Widget>
  );
}

/** Each simulator's mode (spec "Simulated services status"). */
function ServicesStatus() {
  const t = useTranslations("dashboard.services");
  const ts = useTranslations("simulatedServices");
  const services = useQuery(simulatedServicesQuery);
  return (
    <Widget
      title={t("title")}
      query={services}
      testId="widget-services"
      action={<OpenLink href="/configuration/simulated-services">{t("open")}</OpenLink>}
    >
      {(all) => {
        const failing = all.filter((s) => s.mode !== "ok").length;
        return (
          <div className="flex flex-col gap-3">
            <p
              className={cn("font-medium", failing ? "text-destructive" : "text-success")}
              data-testid="services-summary"
            >
              {failing ? t("failing", { count: failing }) : t("allWorking")}
            </p>
            <ul className="flex flex-col gap-1.5 text-sm">
              {all.map((s) => (
                <li
                  key={s.key}
                  className="flex items-center justify-between gap-3"
                  data-testid={`service-${s.key}`}
                >
                  <span className="truncate">{ts(`services.${s.key}.name`)}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
                      s.mode === "ok" && "bg-success-soft text-success",
                      s.mode === "outage" && "bg-danger-soft text-destructive",
                      s.mode === "timeout" && "bg-warning-soft text-warning",
                    )}
                  >
                    {ts(`modes.${s.mode}`)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Widget>
  );
}

/**
 * The applications submitted in one month (current by default, the picker for earlier months):
 * how many, the amount requested, and where they are now (spec "Pipeline").
 */
function PipelineGlance() {
  const t = useTranslations("dashboard.pipeline");
  const peso = usePeso();
  const format = useFormatter();
  const [month, setMonth] = useMonth();
  const list = useQuery(applicationsQuery);
  const monthName = format.dateTime(new Date(`${month}-01T00:00:00Z`), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return (
    <Widget
      title={t("title")}
      query={list}
      testId="widget-pipeline"
      action={
        <div className="flex items-center gap-2">
          <MonthPicker value={month} onChange={setMonth} />
          <OpenLink href="/applications">{t("open")}</OpenLink>
        </div>
      }
    >
      {(all) => {
        const p = pipeline(all, month);
        return (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground" data-testid="pipeline-month">
              <span className="font-medium text-foreground">
                {t("month", { count: p.monthCount, month: monthName })}
              </span>
              {p.monthCount ? ` · ${t("requested", { amount: peso(p.monthRequested) })}` : null}
            </p>
            {/* One bar split by stage, each segment as wide as its share of the month's applications. */}
            {p.monthCount ? (
              <div
                className="flex h-3 overflow-hidden rounded-full bg-muted"
                role="img"
                aria-label={p.stages.map((s) => `${t(`stages.${s.key}`)} ${s.count}`).join(", ")}
                data-testid="pipeline-bar"
              >
                {p.stages
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <div
                      key={s.key}
                      className={cn("h-full", s.bar)}
                      style={{ width: `${(s.count / p.monthCount) * 100}%` }}
                      data-testid={`pipeline-bar-${s.key}`}
                    />
                  ))}
              </div>
            ) : null}
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {p.stages.map((s) => (
                <li
                  key={s.key}
                  className="flex flex-col gap-1 rounded-lg border p-3"
                  data-testid={`pipeline-${s.key}`}
                >
                  <span
                    className={cn(
                      "flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
                      s.tone,
                    )}
                  >
                    <span className={cn("size-2 rounded-full", s.bar)} aria-hidden />
                    {t(`stages.${s.key}`)}
                  </span>
                  <span className="text-2xl font-semibold tabular-nums">{s.count}</span>
                  {s.key === "booking" && p.failed ? (
                    <span className="text-xs text-destructive">
                      {t("failed", { count: p.failed })}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        );
      }}
    </Widget>
  );
}

/**
 * Submitted and booked per submission day of the chosen month (current by default), counted from
 * the application list (spec "Submissions trend"), for users who cannot see the funnel: the same
 * card, picker and chart as `DailyTrend`.
 */
function SubmissionsChart() {
  const t = useTranslations("dashboard.origination");
  const [month, setMonth, period] = useMonth();
  const list = useQuery(applicationsQuery);
  return (
    <Widget
      title={t("dailyTitle")}
      query={list}
      testId="widget-submissions"
      action={<MonthPicker value={month} onChange={setMonth} />}
    >
      {(all) => <DailyChart daily={dailyFromList(all, period)} />}
    </Widget>
  );
}

/**
 * How the chosen month's applications fared when a service was down (spec "Outage resilience"):
 * decisions made with a source unavailable and where they went, booking and e-signature failures
 * and how many cases went through on retry. From the funnel (same request as the daily chart).
 */
function OutageResilience() {
  const t = useTranslations("dashboard.outages");
  const ts = useTranslations("simulatedServices.services");
  const [month, setMonth, period] = useMonth();
  const funnel = useQuery(funnelQuery(period));
  return (
    <Widget
      title={t("title")}
      query={funnel}
      testId="widget-outages"
      action={
        <div className="flex items-center gap-2">
          <MonthPicker value={month} onChange={setMonth} />
          <OpenLink href="/compliance/audit-log">{t("open")}</OpenLink>
        </div>
      }
    >
      {({ outages: o }) => (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1" data-testid="outages-decisions">
            <p className="font-medium">{t("decided", { count: o.decided })}</p>
            {o.decided ? (
              <p className="flex flex-wrap gap-2 text-sm">
                <span className="rounded-full bg-success-soft px-2 py-0.5 text-success">
                  {t("referred", { count: o.referred })}
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5",
                    o.declined
                      ? "bg-danger-soft text-destructive"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {t("declined", { count: o.declined })}
                </span>
              </p>
            ) : null}
          </div>
          <ul className="flex flex-col gap-1.5 text-sm">
            {o.bySource.map((s) => (
              <li
                key={s.source}
                className="flex items-center justify-between gap-3"
                data-testid={`outages-${s.source}`}
              >
                <span className={cn(s.cases === 0 && "text-muted-foreground")}>
                  {ts(`${s.source}.name`)}
                </span>
                <span className="font-medium tabular-nums">{s.cases}</span>
              </li>
            ))}
          </ul>
          <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
            {(["booking", "signature"] as const).map((k) => (
              <div key={k} className="flex flex-col gap-0.5" data-testid={`outages-${k}`}>
                <span className="text-xs text-muted-foreground">{t(k)}</span>
                <span className="font-medium">{t("failures", { failures: o[k].failures })}</span>
                {o[k].cases ? (
                  <span className="text-xs text-muted-foreground">
                    {t("recovered", { recovered: o[k].recovered, cases: o[k].cases })}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
    </Widget>
  );
}

/** The five newest applications (spec "Recent applications"). */
function RecentApplications() {
  const t = useTranslations("dashboard.recent");
  const peso = usePeso();
  const list = useQuery(applicationsQuery);
  return (
    <Widget
      title={t("title")}
      query={list}
      testId="widget-recent"
      action={<OpenLink href="/applications">{t("viewAll")}</OpenLink>}
    >
      {(all) =>
        all.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <Table>
            <TableHeader className="sr-only">
              <TableRow>
                <TableHead>{t("title")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {all.slice(0, 5).map((a) => (
                <TableRow key={a.id} className="tabular-nums" data-testid="recent-row">
                  <TableCell className="pl-0">
                    <Link
                      href={`/applications/${a.id}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {a.reference}
                    </Link>
                  </TableCell>
                  <TableCell>{a.applicant.name}</TableCell>
                  <TableCell className="text-right">
                    {peso(a.approvedTerms?.amount ?? a.amount)}
                  </TableCell>
                  <TableCell className="pr-0 text-right">
                    <StatusBadge status={a.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      }
    </Widget>
  );
}
