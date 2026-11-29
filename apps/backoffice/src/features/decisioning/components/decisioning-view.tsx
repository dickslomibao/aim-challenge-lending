"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { InfoIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";

import { Badge } from "@whitebank/ui/components/badge";
import { Skeleton } from "@whitebank/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@whitebank/ui/components/tabs";
import { cn } from "@whitebank/ui/lib/utils";

import { PageHeader } from "@/components/page-header";
import { usePeso } from "@/lib/money/format";
import { useCan } from "@/lib/session/provider";

import { decisioningConfigQuery } from "../queries";
import type {
  DataSource,
  DecisioningConfig,
  Outcome,
  PolicyRule,
  ReasonType,
  RuleSet,
  RuleType,
  Scorecard,
} from "../types";

/** Configuration › Decisioning, read-only: the rule set in the order a decision runs. */
export function DecisioningView() {
  const t = useTranslations("decisioning");
  const canView = useCan("decisioning.view");
  const config = useQuery({ ...decisioningConfigQuery, enabled: canView });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          config.data ? (
            <Badge variant="outline">
              {t("ruleSetVersion", { version: config.data.ruleSet.version })}
            </Badge>
          ) : null
        }
      />
      <div
        role="note"
        className="flex items-start gap-2 rounded-lg border bg-info-soft px-4 py-3 text-sm text-info"
      >
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>{t("readOnlyNote")}</p>
      </div>
      {!canView ? (
        <StateCard
          role="status"
          title={t("noAccess.title")}
          description={t("noAccess.description")}
        />
      ) : config.isError ? (
        <StateCard role="alert" title={t("loadError.title")}>
          <Button variant="outline" size="sm" onClick={() => config.refetch()}>
            {t("loadError.retry")}
          </Button>
        </StateCard>
      ) : config.data ? (
        <DecisioningContent config={config.data} />
      ) : (
        <Skeleton className="h-96 w-full" aria-busy />
      )}
    </div>
  );
}

/** No-access or load-error message in place of the configuration. */
function StateCard({
  role,
  title,
  description,
  children,
}: {
  role: "status" | "alert";
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div
      role={role}
      className="flex flex-col items-center gap-2 rounded-xl border bg-card shadow-xs px-6 py-14 text-center"
    >
      <p className="font-medium">{title}</p>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  );
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      data-testid={id}
      className="min-w-0 space-y-4 rounded-xl border bg-card shadow-xs p-5"
    >
      <div className="space-y-1">
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Sources({ sources }: { sources: DataSource[] }) {
  const t = useTranslations("decisioning.sources");
  return (
    <div className="flex flex-wrap gap-1">
      {sources.map((s) => (
        <Badge key={s} variant="outline">
          {t(s)}
        </Badge>
      ))}
    </div>
  );
}

/** Knockouts decline (red); referrals send the case to a person (amber). */
const ruleTypeClass: Record<RuleType, string> = {
  knockout: "bg-destructive/10 text-destructive",
  referral: "bg-warning-soft text-warning",
};

function RulesTable({ rules }: { rules: PolicyRule[] }) {
  const t = useTranslations("decisioning.columns");
  const tType = useTranslations("decisioning.ruleTypes");
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-16">{t("order")}</TableHead>
          <TableHead>{t("rule")}</TableHead>
          <TableHead>{t("type")}</TableHead>
          <TableHead>{t("passesWhen")}</TableHead>
          <TableHead>{t("source")}</TableHead>
          <TableHead>{t("code")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rules.map((rule) => (
          <TableRow key={rule.code} data-testid={`rule-${rule.code}`}>
            <TableCell className="tabular-nums">{rule.order}</TableCell>
            <TableCell className="font-medium">{rule.name}</TableCell>
            <TableCell>
              <Badge
                variant="secondary"
                className={ruleTypeClass[rule.type]}
                data-testid={`type-${rule.code}`}
              >
                {tType(rule.type)}
              </Badge>
            </TableCell>
            <TableCell className="min-w-64 whitespace-normal text-muted-foreground">
              {rule.passesWhen}
            </TableCell>
            <TableCell>
              <Sources sources={rule.sources} />
            </TableCell>
            <TableCell>
              <code className="font-mono text-xs">{rule.code}</code>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

const reasonTypeClass: Record<ReasonType, string> = {
  decline: "bg-destructive/10 text-destructive",
  refer: "bg-warning-soft text-warning",
  override: "bg-info-soft text-info",
  counterOffer: "bg-secondary text-secondary-foreground",
};

/** Three tabs in the order a decision runs, so the page does not scroll far. */
function DecisioningContent({ config }: { config: DecisioningConfig }) {
  const t = useTranslations("decisioning");
  const peso = usePeso();
  const { ruleSet } = config;
  const byOrder = [...ruleSet.rules].sort((a, b) => a.order - b.order);

  return (
    <Tabs defaultValue="rules" className="gap-4">
      <TabsList>
        <TabsTrigger value="rules">{t("tabs.rules")}</TabsTrigger>
        <TabsTrigger value="score">{t("tabs.score")}</TabsTrigger>
        <TabsTrigger value="reasons">{t("tabs.reasons")}</TabsTrigger>
      </TabsList>

      <TabsContent value="rules">
        <Section id="rules" title={t("rules.title")} description={t("rules.description")}>
          <RulesTable rules={byOrder} />
          <p className="text-sm text-muted-foreground" data-testid="product-limits">
            {t("rules.limits", {
              limits: config.productLimits.map((l) => `${l.product} ${peso(l.amount)}`).join(", "),
            })}
          </p>
          <div className="space-y-1 rounded-lg border bg-muted/40 p-3" data-testid="unavailable">
            <p className="text-sm font-medium">{t("rules.unavailableTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("rules.unavailable")}</p>
            <div className="flex flex-wrap gap-1 pt-1">
              {config.unavailableCodes.map((c) => (
                <code key={c} className="rounded bg-background px-1.5 py-0.5 font-mono text-xs">
                  {c}
                </code>
              ))}
            </div>
          </div>
        </Section>
      </TabsContent>

      <TabsContent value="score" className="space-y-6">
        <Section
          id="score"
          title={t("score.title")}
          description={t("score.description", {
            base: ruleSet.scorecard.base,
            min: ruleSet.scorecard.scale.min,
            max: ruleSet.scorecard.scale.max,
          })}
        >
          <ScoreBuild scorecard={ruleSet.scorecard} />
        </Section>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Section id="bands" title={t("bands.title")} description={t("bands.description")}>
            <BandBar ruleSet={ruleSet} />
          </Section>
          <Section id="grades" title={t("grades.title")} description={t("grades.description")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("grades.columns.grade")}</TableHead>
                  <TableHead>{t("grades.columns.score")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ruleSet.grades.map((g) => (
                  <TableRow key={g.grade} data-testid={`grade-${g.grade}`}>
                    <TableCell>
                      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
                        {g.grade}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      <ScoreRange min={g.minScore} max={g.maxScore} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Section>
        </div>
      </TabsContent>

      <TabsContent value="reasons">
        <Section
          id="reason-codes"
          title={t("reasonCodes.title")}
          description={t("reasonCodes.description")}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("reasonCodes.columns.code")}</TableHead>
                <TableHead>{t("reasonCodes.columns.type")}</TableHead>
                <TableHead>{t("reasonCodes.columns.staff")}</TableHead>
                <TableHead>{t("reasonCodes.columns.borrower")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {config.reasonCodes.map((r) => (
                <TableRow key={r.code} data-testid={`reason-${r.code}`}>
                  <TableCell>
                    <code className="font-mono text-xs">{r.code}</code>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className={reasonTypeClass[r.type]}>
                      {t(`reasonTypes.${r.type}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="min-w-56 whitespace-normal">{r.staff}</TableCell>
                  <TableCell className="min-w-56 whitespace-normal text-muted-foreground">
                    {r.borrower}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </TabsContent>
    </Tabs>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

function ScoreBuild({ scorecard }: { scorecard: Scorecard }) {
  const t = useTranslations("decisioning");
  return (
    <div className="space-y-5">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("score.columns.factor")}</TableHead>
            <TableHead>{t("score.columns.when")}</TableHead>
            <TableHead className="text-right">{t("score.columns.points")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="font-medium" colSpan={2}>
              {t("score.base", { base: scorecard.base })}
            </TableCell>
            <TableCell className="text-right tabular-nums">{scorecard.base}</TableCell>
          </TableRow>
          {scorecard.factors.flatMap((f) =>
            f.points.map((p, i) => (
              <TableRow key={`${f.key}-${i}`} data-testid={`factor-${f.key}-${i}`}>
                <TableCell className="align-top">
                  {i === 0 ? (
                    <div className="space-y-1">
                      <p className="font-medium">{f.name}</p>
                      <Sources sources={f.sources} />
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">{p.when}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {p.perYear ? t("score.perYear", { points: signed(p.points) }) : signed(p.points)}
                </TableCell>
              </TableRow>
            )),
          )}
        </TableBody>
      </Table>
    </div>
  );
}

function ScoreRange({ min, max }: { min: number | null; max: number | null }) {
  const t = useTranslations("decisioning.bands");
  if (min === null && max !== null) return <>{t("below", { max: max + 1 })}</>;
  if (max === null && min !== null) return <>{t("from", { min })}</>;
  return <>{t("range", { min: min ?? 0, max: max ?? 0 })}</>;
}

const bandClass: Record<Outcome, string> = {
  decline: "bg-destructive/15 text-destructive",
  refer: "bg-warning-soft text-warning",
  autoApprove: "bg-success-soft text-success",
};

/** Bands drawn to scale on the score range. */
function BandBar({ ruleSet }: { ruleSet: RuleSet }) {
  const t = useTranslations("decisioning");
  const { min, max } = ruleSet.scorecard.scale;
  const span = max - min;

  return (
    <div className="space-y-4">
      <div role="img" aria-label={t("bands.scaleLabel", { min, max })} className="relative">
        <div className="flex h-9 overflow-hidden rounded-lg border">
          {ruleSet.bands.map((b) => {
            const from = b.minScore ?? min;
            const to = b.maxScore === null ? max : b.maxScore + 1;
            return (
              <div
                key={b.outcome}
                className={cn(
                  "flex items-center justify-center text-xs font-semibold",
                  bandClass[b.outcome],
                )}
                style={{ width: `${((to - from) / span) * 100}%` }}
              >
                <span className="truncate px-1">{t(`outcomes.${b.outcome}`)}</span>
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground tabular-nums">
          <span>{min}</span>
          <span>{max}</span>
        </div>
      </div>

      <ul className="grid gap-3 sm:grid-cols-3">
        {ruleSet.bands.map((b) => (
          <li
            key={b.outcome}
            data-testid={`band-${b.outcome}`}
            className="space-y-1 rounded-lg border p-3"
          >
            <Badge variant="secondary" className={bandClass[b.outcome]}>
              {t(`outcomes.${b.outcome}`)}
            </Badge>
            <p className="text-sm font-medium tabular-nums">
              <ScoreRange min={b.minScore} max={b.maxScore} />
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
