"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeftIcon, TriangleAlertIcon } from "lucide-react";

import { Badge } from "@whitebank/ui/components/badge";
import { cn } from "@whitebank/ui/lib/utils";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@whitebank/ui/components/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { PageHeader } from "@/components/page-header";
import { isApiError } from "@/lib/api/errors";
import { usePeso } from "@/lib/money/format";
import { useCan } from "@/lib/session/provider";

import { applicationQuery } from "../queries";
import type { ApplicationDetail, Decision, RuleResult } from "../types";
import { LoadError, NoAccess } from "./access-states";
import { NextStepPanel } from "./next-step-panel";
import { shownTerms } from "../types";
import { ReasonCodeList } from "./reason-code-list";
import { RepaymentScheduleTab } from "./repayment-schedule";
import { RevealAccount } from "./step-parts";
import { StatusBadge } from "./status-badge";

/** Applications › one application: the request, its automated decision and its history. */
export function ApplicationDetailView({ id }: { id: string }) {
  const t = useTranslations("applications.detail");
  const canView = useCan("application.view");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <Link
        href="/applications"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        {t("back")}
      </Link>
      {canView ? <DetailContent id={id} /> : <NoAccess />}
    </div>
  );
}

function DetailContent({ id }: { id: string }) {
  const t = useTranslations("applications.detail");
  const application = useQuery(applicationQuery(id));

  if (application.isError) {
    if (isApiError(application.error) && application.error.status === 404)
      return (
        <div
          role="status"
          className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
        >
          <p className="font-medium">{t("notFound.title")}</p>
          <p className="text-sm text-muted-foreground">{t("notFound.description")}</p>
        </div>
      );
    return <LoadError onRetry={() => application.refetch()} />;
  }
  if (!application.data) return <Skeleton className="h-96 w-full" aria-busy />;
  return <Detail application={application.data} />;
}

function useWhen() {
  const format = useFormatter();
  return (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila",
    });
}

/**
 * Read top to bottom: who and what (header and key facts), what to do now (next step), then the
 * detail behind tabs so the page never shows everything at once.
 */
function Detail({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.detail");
  const when = useWhen();
  // Inactive tabs stay mounted (hidden with CSS) so their content keeps its place and state.
  const tab = "min-w-0 data-[state=inactive]:hidden";

  return (
    <>
      <PageHeader
        title={`${a.reference} · ${a.applicant.name}`}
        description={t("submittedBy", { name: a.createdBy.name, at: when(a.createdAt) })}
        titleAddon={<StatusBadge status={a.status} size="lg" />}
      />
      <KeyFacts application={a} />
      <NextStepPanel application={a} />
      <Tabs defaultValue="summary" className="gap-4">
        <TabsList>
          <TabsTrigger value="summary">{t("tabs.summary")}</TabsTrigger>
          <TabsTrigger value="details">{t("tabs.details")}</TabsTrigger>
          <TabsTrigger value="history">
            {t("tabs.history", { count: a.history.length })}
          </TabsTrigger>
          {a.status === "booked" ? (
            <TabsTrigger value="schedule">{t("tabs.schedule")}</TabsTrigger>
          ) : null}
        </TabsList>
        <TabsContent value="summary" forceMount className={tab}>
          <div className="grid gap-6 lg:grid-cols-2">
            <DecisionPanel decision={a.decision} />
            <RequestPanel application={a} />
          </div>
        </TabsContent>
        <TabsContent value="details" forceMount className={tab}>
          <div className="flex flex-col gap-6">
            <RuleResults rules={a.decision.ruleResults} />
            <div className="grid gap-6 lg:grid-cols-2">
              {a.decision.score !== null ? <ScoreLines decision={a.decision} /> : null}
              <Inputs decision={a.decision} />
            </div>
          </div>
        </TabsContent>
        <TabsContent value="history" forceMount className={tab}>
          <History application={a} />
        </TabsContent>
        {a.status === "booked" ? (
          // Not force-mounted: the schedule is read from core only when this tab opens.
          <TabsContent value="schedule" className="min-w-0">
            <RepaymentScheduleTab applicationId={a.id} />
          </TabsContent>
        ) : null}
      </Tabs>
    </>
  );
}

/** The four numbers people look for first. */
function KeyFacts({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.detail");
  const ta = useTranslations("applications");
  const peso = usePeso();
  const d = a.decision;
  // Once approved, the approved terms; the request stays as submitted (Request panel).
  const shown = shownTerms(a);
  const priced = a.agreement?.disclosure ?? a.offer;
  const rate = priced?.rate ?? d.rate;
  const payment = priced?.monthlyPayment ?? d.monthlyPayment;
  const facts: [string, ReactNode, string?][] = [
    [
      t("fields.amount"),
      peso(shown.amount),
      shown.amount !== a.amount ? t("requested", { value: peso(a.amount) }) : undefined,
    ],
    [
      t("fields.tenor"),
      ta("tenorMonths", { months: shown.tenorMonths }),
      shown.tenorMonths !== a.tenorMonths
        ? t("requested", { value: ta("tenorMonths", { months: a.tenorMonths }) })
        : undefined,
    ],
    [t("repayment"), payment ? peso(payment) : "—", rate ? t("ratePerMonth", { rate }) : undefined],
    [
      t("score"),
      d.score ?? t("notScored"),
      d.grade ? t("gradeValue", { grade: d.grade }) : undefined,
    ],
  ];
  return (
    <dl
      className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4"
      data-testid="key-facts"
    >
      {facts.map(([label, value, hint]) => (
        <div key={label} className="flex min-w-0 flex-col gap-0.5 bg-card px-4 py-3">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

function Panel({
  title,
  children,
  testId,
}: {
  title: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
      data-testid={testId}
      aria-label={title}
    >
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function DecisionPanel({ decision: d }: { decision: Decision }) {
  const t = useTranslations("applications.detail");
  const when = useWhen();
  const manual = d.unavailable.length > 0 && d.outcome === "referred";

  return (
    <Panel title={t("decision")} testId="decision">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={d.outcome} />
        <p className="font-medium">{t(`outcome.${d.outcome}`)}</p>
      </div>
      {manual ? (
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg border bg-warning-soft px-4 py-3 text-sm text-warning"
          data-testid="manual-review"
        >
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            {t("manualReview", {
              services: d.unavailable.map((s) => t(`sources.${s}`)).join(", "),
            })}
          </p>
        </div>
      ) : null}
      <div className="space-y-2">
        <h3 className="text-sm font-medium">{t("reasons")}</h3>
        {d.reasonCodes.length ? (
          <ReasonCodeList codes={d.reasonCodes} testId="reason-codes" />
        ) : (
          <p className="text-sm text-muted-foreground">{t("noReasons")}</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("ruleSet", { version: d.ruleSetVersion, at: when(d.decidedAt) })}
      </p>
    </Panel>
  );
}

const resultTone: Record<RuleResult["result"], string> = {
  passed: "bg-success-soft text-success",
  failed: "bg-destructive/10 text-destructive",
  not_evaluated: "bg-muted text-muted-foreground",
};

function RuleResults({ rules }: { rules: RuleResult[] }) {
  const t = useTranslations("applications.detail");
  const count = (r: RuleResult["result"]) => rules.filter((x) => x.result === r).length;
  return (
    <Panel title={t("rules")} testId="rule-results">
      <p className="text-sm text-muted-foreground" data-testid="rules-summary">
        {t("rulesSummary", {
          passed: count("passed"),
          failed: count("failed"),
          skipped: count("not_evaluated"),
        })}
      </p>
      <div className="-mx-5 overflow-x-auto">
        <Table>
          <TableBody>
            {rules.map((r) => (
              <TableRow key={r.code} data-testid={`rule-${r.code}`}>
                <TableCell className="pl-5">
                  <p className="font-medium">{r.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{r.code}</p>
                </TableCell>
                <TableCell>
                  <Badge variant="outline">{t(`ruleType.${r.type}`)}</Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground tabular-nums">
                  {r.value ?? "—"}
                </TableCell>
                <TableCell className="pr-5 text-right">
                  <Badge variant="secondary" className={resultTone[r.result]}>
                    {t(`ruleResult.${r.result}`)}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Panel>
  );
}

function ScoreLines({ decision: d }: { decision: Decision }) {
  const t = useTranslations("applications.detail");
  const base = (d.score ?? 0) - d.scoreLines.reduce((sum, l) => sum + l.points, 0);
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  return (
    <Panel title={t("scoreLines")} testId="score-lines">
      <div className="-mx-5 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{t("base")}</TableHead>
              <TableHead className="pr-5 text-right tabular-nums">{base}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {d.scoreLines.map((l) => (
              <TableRow key={l.factor}>
                <TableCell className="pl-5">{l.name}</TableCell>
                <TableCell className="pr-5 text-right tabular-nums">{signed(l.points)}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="pl-5 font-semibold">{t("total")}</TableCell>
              <TableCell className="pr-5 text-right font-semibold tabular-nums">
                {d.score}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Panel>
  );
}

function Inputs({ decision: d }: { decision: Decision }) {
  const t = useTranslations("applications.detail.inputFields");
  const tp = useTranslations("applications.detail");
  const peso = usePeso();
  const i = d.inputs;
  const unavailable = (source: string) => d.unavailable.some((s) => s === source);
  return (
    <Panel title={tp("inputs")} testId="inputs">
      <Facts
        rows={[
          [t("applicationDate"), i.applicationDate],
          [t("age"), t("ageValue", { years: i.ageYears })],
          [t("yearsAsCustomer"), i.yearsAsCustomer],
          [t("dti"), i.dtiPercent ? `${i.dtiPercent}%` : t("unavailable")],
          [
            t("bureau"),
            i.bureau
              ? t("bureauValue", {
                  file: i.bureau.file,
                  months: i.bureau.historyMonths,
                  debts: peso(i.bureau.monthlyDebts),
                })
              : t("unavailable"),
          ],
          [
            t("kycAml"),
            i.kycAml
              ? t("kycValue", {
                  identity: i.kycAml.identityVerified
                    ? t("identityVerified")
                    : t("identityNotVerified"),
                  watchlist: i.kycAml.watchlistHit ? t("watchlistHit") : t("noWatchlistHit"),
                })
              : t("unavailable"),
          ],
          [
            t("customer"),
            i.customer
              ? t("customerValue", {
                  since: i.customer.customerSince,
                  months: i.customer.salaryMonthsLast6,
                })
              : unavailable("coreCustomer")
                ? t("unavailable")
                : t("notCustomer"),
          ],
        ]}
      />
    </Panel>
  );
}

function RequestPanel({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.detail");
  const ta = useTranslations("applications");
  const peso = usePeso();
  return (
    <Panel title={t("request")} testId="request">
      <Facts
        rows={[
          [t("fields.applicant"), a.applicant.name],
          [t("fields.dateOfBirth"), a.applicant.dateOfBirth],
          [t("fields.employer"), a.applicant.employer],
          [
            t("fields.product"),
            t("productVersion", { name: a.product.name, version: a.productVersion }),
          ],
          [t("fields.amount"), peso(a.amount)],
          [t("fields.tenor"), ta("tenorMonths", { months: a.tenorMonths })],
          [t("fields.purpose"), a.purpose],
          [t("fields.income"), peso(a.monthlyIncome)],
          [t("fields.consents"), t("consentsGiven", { version: a.termsVersion })],
        ]}
      />
    </Panel>
  );
}

function History({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.detail");
  const ts = useTranslations("applications.status");
  const tc = useTranslations("applications.channels");
  const ti = useTranslations("applications.infoItems");
  const peso = usePeso();
  const when = useWhen();
  const { ref: listRef, cols } = useColumns<HTMLOListElement>();
  return (
    <Panel title={t("history")} testId="history">
      {/*
        A timeline read like text: each row runs left to right, cards joined through their middle,
        and a return line runs from the end of a row back to the start of the next. Cards in a row
        share its height. In one column (narrow screens) the cards simply stack, with no lines.
      */}
      <ol
        ref={listRef}
        className={cn("grid", cols > 1 ? "gap-8" : "gap-3")}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {a.history.map((e, index) => {
          const row = Math.floor(index / cols);
          const k = index % cols;
          const hasNext = index < a.history.length - 1;
          const rowEnd = k === cols - 1;
          const last = !hasNext;
          return (
            <li
              key={`${e.at}-${index}`}
              className="relative flex"
              style={{ gridRow: row + 1, gridColumn: k + 1 }}
            >
              {hasNext && !rowEnd ? (
                // To the next card in this row, through the middle.
                <span
                  className="absolute top-1/2 left-full h-px w-8 bg-border"
                  data-testid="history-line"
                  aria-hidden
                />
              ) : null}
              {cols > 1 && row > 0 && k === 0 ? (
                // The return line in the gap above: down from the previous row's last card,
                // back to the left, and down into this card.
                <span
                  className="absolute bottom-full left-1/2 h-8"
                  data-testid="history-return"
                  style={{ width: `calc((100% + 2rem) * ${cols - 1})` }}
                  aria-hidden
                >
                  <span className="absolute top-0 right-0 h-1/2 w-px bg-border" />
                  <span className="absolute top-1/2 right-0 left-0 h-px -translate-y-1/2 bg-border" />
                  <span className="absolute bottom-0 left-0 h-1/2 w-px bg-border" />
                </span>
              ) : null}
              <div
                className={cn(
                  "flex w-full flex-col gap-0.5 rounded-lg border bg-card px-3 py-2 text-sm",
                  last && "border-primary",
                )}
              >
                <p className="font-medium">
                  {e.action === "decided"
                    ? t("events.decided", { outcome: e.outcome ? ts(e.outcome) : "—" })
                    : e.action === "signed" && e.signer
                      ? t("events.signedBy", { name: e.signer })
                      : e.automatic && e.action === "sent_for_signature"
                        ? t("events.sentAutomatically")
                        : e.automatic && e.action === "signature_failed"
                          ? t("events.sendFailedAutomatically")
                          : t(`events.${e.action}`)}
                </p>
                {e.delivery ? (
                  <p className="text-xs text-muted-foreground">
                    {e.delivery.to
                      ? t("deliveryTo", {
                          channel: tc(e.delivery.channel),
                          to: e.delivery.to,
                        })
                      : tc(e.delivery.channel)}
                  </p>
                ) : null}
                {e.items.length ? (
                  <p className="text-xs text-muted-foreground">
                    {e.items.map((i) => ti(i)).join(", ")}
                  </p>
                ) : null}
                {e.amount ? (
                  <p className="text-xs text-muted-foreground">{peso(e.amount)}</p>
                ) : null}
                {e.account ? (
                  <p className="text-xs text-muted-foreground">
                    <RevealAccount account={e.account} />
                  </p>
                ) : null}
                {e.note ? (
                  <p className="font-mono text-xs text-muted-foreground">{e.note}</p>
                ) : null}
                {e.reasonCodes.length ? (
                  <p className="font-mono text-xs text-muted-foreground">
                    {e.reasonCodes.join(", ")}
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {e.action === "signed"
                    ? when(e.at)
                    : `${e.actor?.name ?? t("system")} · ${when(e.at)}`}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** Columns that fit the element's width (about 15rem a card), kept up to date as it resizes. */
function useColumns<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [cols, setCols] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => setCols(Math.max(1, Math.min(4, Math.floor((el.clientWidth + 32) / 272))));
    fit();
    // The tab is mounted hidden (width 0), so its width is followed as it is shown or resized.
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, cols };
}
