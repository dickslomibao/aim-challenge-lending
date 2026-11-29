"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { CircleCheckIcon, ClockIcon, TriangleAlertIcon } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@whitebank/ui/components/alert-dialog";
import { Button } from "@whitebank/ui/components/button";
import { Checkbox } from "@whitebank/ui/components/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@whitebank/ui/components/field";
import { Input } from "@whitebank/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";

import { usePeso } from "@/lib/money/format";
import { compareAmounts } from "@/lib/money/money";
import { AmountInput, WholeNumberInput } from "@/components/number-inputs";
import { useCan, useSession } from "@/lib/session/provider";

import { decideApproval, recommend, recordInfoReceived, requestInfo } from "../actions";
import { reviewReasonsQuery } from "../queries";
import {
  infoItems,
  recommendationOutcomes,
  type ApplicationDetail,
  type InfoItem,
  type Recommendation,
  type RecommendationOutcome,
  type ReviewReason,
} from "../types";
import { FORM_DIALOG, Facts, StepColumns, useStep, useWhen } from "./step-parts";
import { ReasonCodeList } from "./reason-code-list";

/**
 * Earlier recommendation rounds, oldest first: terms, reason and note, and the approver's
 * decision with the reason for return. Rounds are kept, never overwritten.
 */
function EarlierRounds({ rounds }: { rounds: Recommendation[] }) {
  const t = useTranslations("applications.nextStep.rounds");
  const ta = useTranslations("applications.nextStep.approval");
  const to = useTranslations("applications.outcomes");
  const peso = usePeso();
  const when = useWhen();
  if (!rounds.length) return null;
  return (
    <section className="flex flex-col gap-2" aria-label={t("title")} data-testid="earlier-rounds">
      <h3 className="text-sm font-medium">{t("title")}</h3>
      <ol className="flex flex-col gap-3">
        {rounds.map((r) => (
          <li
            key={r.round}
            className="flex flex-col gap-1 rounded-lg border bg-muted/40 px-3 py-2 text-sm"
            data-testid={`round-${r.round}`}
          >
            <p className="font-medium">
              {t("round", { round: r.round })} · {to(r.outcome)}
              {r.amount && r.tenorMonths && r.rate && r.monthlyPayment
                ? ` · ${ta("termsValue", {
                    amount: peso(r.amount),
                    months: r.tenorMonths,
                    rate: r.rate,
                    monthly: peso(r.monthlyPayment),
                  })}`
                : null}
            </p>
            <p className="text-muted-foreground">
              <code className="font-mono text-xs">{r.reason.code}</code> · {r.note}
            </p>
            <p className="text-xs text-muted-foreground">
              {ta("by")}: {r.recommendedBy.name} · {when(r.recommendedAt)}
            </p>
            {r.decision === "returned" && r.decidedBy && r.decidedAt ? (
              <div className="mt-1 border-l-2 border-warning pl-2">
                <p className="text-xs text-muted-foreground">
                  {t("returnedBy", { name: r.decidedBy.name, at: when(r.decidedAt) })}
                </p>
                <p>
                  <span className="font-medium">{t("reasonForReturn")}:</span> {r.decisionNote}
                </p>
              </div>
            ) : r.decision ? (
              <p className="text-xs text-muted-foreground">{t(`decision.${r.decision}`)}</p>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Reason-code type each recommendation needs (same rule as the API). */
const REASON_TYPE: Record<RecommendationOutcome, ReviewReason["type"]> = {
  approve: "override",
  counter_offer: "counterOffer",
  decline: "decline",
};

/**
 * F2 steps 2–6 on a referred case (spec "Case review", "Information requests", "Recommendation"):
 * the triggers and earlier rounds for `referral.review` (officer and approvers, read-only for
 * approvers); information requests and the recommendation form only for `terms.recommend` (the
 * loan officer). Hiding is UX only; the API checks every call.
 */
export function ReviewStep({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep.review");
  const th = useTranslations("applications.nextStep.actionsHeader");
  const canReview = useCan("referral.review");
  const canRecommend = useCan("terms.recommend");

  if (!canReview)
    return (
      <p className="text-sm text-muted-foreground" data-testid="review-waiting">
        {t("waiting")}
      </p>
    );
  // The officer's actions (F2 steps 3–6) sit on the right, beside the context they act on.
  return (
    <StepColumns
      title={th("review.title")}
      description={canRecommend ? th("review.description") : undefined}
      context={
        <>
          <p className="text-sm text-muted-foreground">{t("intro")}</p>
          <Triggers application={a} />
          {/* After a Return: what was recommended before and why it came back. */}
          <EarlierRounds rounds={a.recommendations} />
        </>
      }
      actions={
        canRecommend ? (
          <>
            <InfoActions application={a} />
            <RecommendForm application={a} />
          </>
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="review-read-only">
            {t("readOnly")}
          </p>
        )
      }
    />
  );
}

function Triggers({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep.review");
  const ts = useTranslations("applications.detail.sources");
  const triggers = a.decision.reasonCodes.filter((r) => r.type === "refer");
  return (
    <div className="flex flex-col gap-2" data-testid="review-triggers">
      <h3 className="text-sm font-medium">{t("triggers")}</h3>
      {a.decision.unavailable.length ? (
        <p className="flex items-start gap-2 text-sm text-warning">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("manualReview", { services: a.decision.unavailable.map((s) => ts(s)).join(", ") })}
        </p>
      ) : null}
      <ReasonCodeList codes={triggers} />
    </div>
  );
}

function InfoActions({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep.review.info");
  const ti = useTranslations("applications.infoItems");
  const when = useWhen();
  const outstanding = a.infoRequests.filter((r) => r.receivedAt === null).map((r) => r.item);
  // Documents that can be requested now: anything not already waiting.
  const requestable = infoItems.filter((i) => !outstanding.includes(i));

  return (
    <section className="flex flex-col gap-3 border-t pt-4" aria-label={t("title")}>
      <h3 className="text-sm font-medium">{t("title")}</h3>
      {a.infoRequests.length ? (
        <ul className="flex flex-col gap-1.5" data-testid="info-requests">
          {a.infoRequests.map((r, index) => (
            <li
              key={`${r.item}-${index}`}
              className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
            >
              <span className="flex items-center gap-2">
                {r.receivedAt ? (
                  <CircleCheckIcon className="size-4 text-success" aria-hidden />
                ) : (
                  <ClockIcon className="size-4 text-warning" aria-hidden />
                )}
                {ti(r.item)}
              </span>
              <span className="text-xs text-muted-foreground">
                {r.receivedAt
                  ? t("receivedBy", { at: when(r.receivedAt) })
                  : `${t("outstanding")} · ${t("requested", {
                      name: r.requestedBy.name,
                      at: when(r.requestedAt),
                    })}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <ItemsDialog
          applicationId={a.id}
          mode="request"
          choices={requestable}
          trigger={
            <Button variant="outline" disabled={!requestable.length}>
              {t("request")}
            </Button>
          }
        />
        <ItemsDialog
          applicationId={a.id}
          mode="received"
          choices={outstanding}
          trigger={
            <Button variant="outline" disabled={!outstanding.length}>
              {t("received")}
            </Button>
          }
        />
      </div>
    </section>
  );
}

/**
 * The checkbox modal for requesting documents or recording which ones arrived. Requests are
 * checkboxes only; receipts add an optional verified monthly income.
 */
function ItemsDialog({
  applicationId,
  mode,
  choices,
  trigger,
}: {
  applicationId: string;
  mode: "request" | "received";
  choices: InfoItem[];
  trigger: ReactNode;
}) {
  const t = useTranslations("applications.nextStep.review.info");
  const tc = useTranslations("applications.nextStep");
  const ti = useTranslations("applications.infoItems");
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<InfoItem[]>([]);
  const [income, setIncome] = useState<string | null>(null);
  const [incomeError, setIncomeError] = useState(false);
  const incomeOk = income === null || compareAmounts(income, "0") > 0;
  const save = useStep(() =>
    mode === "request"
      ? requestInfo(applicationId, picked)
      : recordInfoReceived(applicationId, picked, income ?? undefined),
  );
  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setPicked([]);
      setIncome(null);
      setIncomeError(false);
    }
  };
  const toggle = (item: InfoItem, on: boolean) =>
    setPicked((p) => (on ? [...p, item] : p.filter((i) => i !== item)));

  return (
    <AlertDialog open={open} onOpenChange={reset}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent className={FORM_DIALOG}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {mode === "request" ? t("requestTitle") : t("receivedTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {mode === "request" ? t("requestDescription") : t("receivedDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2.5" data-testid={`info-${mode}-items`}>
          {choices.map((item) => (
            <label key={item} className="flex items-center gap-2.5 text-sm">
              <Checkbox
                checked={picked.includes(item)}
                onCheckedChange={(v) => toggle(item, v === true)}
              />
              {ti(item)}
            </label>
          ))}
        </div>
        {mode === "received" ? (
          <Field data-invalid={incomeError ? true : undefined}>
            <FieldLabel htmlFor="info-income">{t("income")}</FieldLabel>
            <AmountInput
              id="info-income"
              value={income}
              aria-invalid={incomeError ? true : undefined}
              onChange={(value) => {
                setIncome(value);
                setIncomeError(false);
              }}
            />
            {incomeError ? (
              <FieldError>{t("errors.income")}</FieldError>
            ) : (
              <FieldDescription>{t("incomeHint")}</FieldDescription>
            )}
          </Field>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={save.isPending}>{tc("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={!picked.length || save.isPending}
            onClick={(event) => {
              // Keep the dialog open while saving or when the income needs fixing.
              event.preventDefault();
              if (!incomeOk) {
                setIncomeError(true);
                return;
              }
              save.mutate(undefined, { onSuccess: (result) => result.ok && reset(false) });
            }}
          >
            {mode === "request" ? t("requestAction") : t("receivedAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type FormErrors = Partial<Record<"amount" | "tenor" | "reason" | "note", string>>;

/** The recommendation section: one button per outcome, each opening its own modal. */
function RecommendForm({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep.review.recommend");
  return (
    <section className="flex flex-col gap-3 border-t pt-4" aria-label={t("title")}>
      <h3 className="text-sm font-medium">{t("title")}</h3>
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <div className="flex flex-wrap gap-2">
        {recommendationOutcomes.map((o) => (
          <RecommendDialog key={o} application={a} outcome={o} />
        ))}
      </div>
    </section>
  );
}

/**
 * One recommendation in a modal: amount and tenor only for a counter-offer, a reason code of the
 * matching type, and a note. Errors from the API land on the fields.
 */
function RecommendDialog({
  application: a,
  outcome,
}: {
  application: ApplicationDetail;
  outcome: RecommendationOutcome;
}) {
  const t = useTranslations("applications.nextStep.review.recommend");
  const tc = useTranslations("applications.nextStep");
  const to = useTranslations("applications.outcomes");
  const peso = usePeso();
  const reasons = useQuery(reviewReasonsQuery);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<string | null>(null);
  const [tenor, setTenor] = useState("");
  const [reasonCode, setReasonCode] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [checked, setChecked] = useState(false);

  const counter = outcome === "counter_offer";
  const tenorMonths = /^\d+$/.test(tenor) ? Number(tenor) : null;
  const choices = (reasons.data ?? []).filter((r) => r.type === REASON_TYPE[outcome]);
  const clientErrors: FormErrors = {
    ...(counter && !amount ? { amount: t("errors.amount") } : {}),
    ...(counter && !tenorMonths ? { tenor: t("errors.tenor") } : {}),
    ...(!choices.some((r) => r.code === reasonCode) ? { reason: t("errors.reason") } : {}),
    ...(!note.trim() ? { note: t("errors.note") } : {}),
  };
  const shown: FormErrors = { ...(checked ? clientErrors : {}), ...errors };
  const valid = Object.keys(clientErrors).length === 0;
  const clear = (key: keyof FormErrors) => setErrors(({ [key]: _, ...rest }) => rest);
  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setAmount(null);
      setTenor("");
      setReasonCode("");
      setNote("");
      setErrors({});
      setChecked(false);
    }
  };

  const submit = useStep(
    () =>
      recommend(a.id, {
        outcome,
        ...(counter ? { amount: amount ?? undefined, tenorMonths: tenorMonths ?? undefined } : {}),
        reasonCode,
        note: note.trim(),
      }),
    (codes) =>
      setErrors({
        ...(codes.includes("amount_out_of_range") ? { amount: t("errors.amountRange") } : {}),
        ...(codes.includes("tenor_out_of_range") ? { tenor: t("errors.tenorRange") } : {}),
        ...(codes.includes("reason_mismatch") ? { reason: t("errors.reasonMismatch") } : {}),
        ...(codes.includes("note_required") ? { note: t("errors.note") } : {}),
      }),
  );

  return (
    <AlertDialog open={open} onOpenChange={reset}>
      <AlertDialogTrigger asChild>
        <Button variant={outcome === "decline" ? "outline" : "default"}>{to(outcome)}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={FORM_DIALOG}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(`dialog.${outcome}.title`)}</AlertDialogTitle>
          <AlertDialogDescription>
            {outcome === "approve"
              ? t("dialog.approve.description", {
                  amount: peso(a.amount),
                  months: a.tenorMonths,
                })
              : t(`dialog.${outcome}.description`)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-3">
          {counter ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field data-invalid={shown.amount ? true : undefined}>
                <FieldLabel htmlFor="recommend-amount">{t("amount")}</FieldLabel>
                <AmountInput
                  id="recommend-amount"
                  value={amount}
                  aria-invalid={shown.amount ? true : undefined}
                  onChange={(value) => {
                    setAmount(value);
                    clear("amount");
                  }}
                />
                {shown.amount ? <FieldError>{shown.amount}</FieldError> : null}
              </Field>
              <Field data-invalid={shown.tenor ? true : undefined}>
                <FieldLabel htmlFor="recommend-tenor">{t("tenor")}</FieldLabel>
                <WholeNumberInput
                  id="recommend-tenor"
                  value={tenor}
                  aria-invalid={shown.tenor ? true : undefined}
                  onChange={(e) => {
                    setTenor(e.target.value.trim());
                    clear("tenor");
                  }}
                />
                {shown.tenor ? <FieldError>{shown.tenor}</FieldError> : null}
              </Field>
            </div>
          ) : null}
          <Field data-invalid={shown.reason ? true : undefined}>
            <FieldLabel htmlFor={`recommend-reason-${outcome}`}>{t("reason")}</FieldLabel>
            <Select
              value={reasonCode}
              onValueChange={(v) => {
                setReasonCode(v);
                clear("reason");
              }}
            >
              <SelectTrigger
                id={`recommend-reason-${outcome}`}
                className="w-full min-w-0 [&_[data-slot=select-value]]:truncate"
                aria-invalid={!!shown.reason}
              >
                <SelectValue placeholder={t("reasonPlaceholder")} />
              </SelectTrigger>
              {/* Opens below the field at its width, instead of over the modal's other fields. */}
              <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
                {choices.map((r) => (
                  <SelectItem key={r.code} value={r.code}>
                    {r.code} · {r.staff}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {shown.reason ? <FieldError>{shown.reason}</FieldError> : null}
          </Field>
          <Field data-invalid={shown.note ? true : undefined}>
            <FieldLabel htmlFor={`recommend-note-${outcome}`}>{t("note")}</FieldLabel>
            <Input
              id={`recommend-note-${outcome}`}
              value={note}
              maxLength={500}
              aria-invalid={shown.note ? true : undefined}
              onChange={(e) => {
                setNote(e.target.value);
                clear("note");
              }}
            />
            {shown.note ? (
              <FieldError>{shown.note}</FieldError>
            ) : (
              <FieldDescription>{t("noteHint")}</FieldDescription>
            )}
          </Field>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={submit.isPending}>{tc("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={submit.isPending}
            onClick={(event) => {
              // Stay open while saving, or until the fields are filled in.
              event.preventDefault();
              if (!valid) {
                setChecked(true);
                return;
              }
              submit.mutate(undefined, { onSuccess: (result) => result.ok && reset(false) });
            }}
          >
            {t("action")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * F2 step 7 on a recommended case (spec "Approval within authority"): the recommendation and,
 * for an approver who did not recommend it, Approve (only within their limit), Decline, Return.
 */
export function ApprovalStep({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep.approval");
  const th = useTranslations("applications.nextStep.actionsHeader");
  const to = useTranslations("applications.outcomes");
  const peso = usePeso();
  const when = useWhen();
  const canApprove = useCan("application.approve");
  const me = useSession();
  const r = a.recommendation;
  if (!r) return null;

  const isRecommender = me?.id === r.recommendedBy.id;
  const limit = me?.authorityLimit ?? null;
  // Every action needs authority over the case: the recommended amount, or the requested
  // amount for a decline recommendation (same rule as the API).
  const caseAmount = r.amount ?? a.amount;
  const aboveLimit = limit === null || compareAmounts(caseAmount, limit) > 0;
  const declineRec = r.outcome === "decline";

  return (
    <StepColumns
      title={th("approval.title")}
      description={
        canApprove && !isRecommender
          ? th(declineRec ? "approval.declineDescription" : "approval.description")
          : undefined
      }
      context={
        <>
          <p className="text-sm text-muted-foreground">{t("intro")}</p>
          <Facts
            testId="recommendation"
            rows={[
              [t("outcome"), to(r.outcome)],
              ...(r.amount && r.tenorMonths && r.rate && r.monthlyPayment
                ? ([
                    [
                      t("terms"),
                      t("termsValue", {
                        amount: peso(r.amount),
                        months: r.tenorMonths,
                        rate: r.rate,
                        monthly: peso(r.monthlyPayment),
                      }),
                    ],
                  ] as [string, string][])
                : []),
              [t("reason"), `${r.reason.code} · ${r.reason.staff}`],
              [t("note"), r.note],
              [t("by"), `${r.recommendedBy.name} · ${when(r.recommendedAt)}`],
            ]}
          />
          <EarlierRounds rounds={a.recommendations.filter((x) => x.round !== r.round)} />
        </>
      }
      actions={
        isRecommender ? (
          <p className="text-sm text-muted-foreground" data-testid="approval-recommender">
            {t("isRecommender")}
          </p>
        ) : canApprove ? (
          <div className="flex flex-col gap-3">
            {aboveLimit ? (
              <p className="text-sm text-warning" data-testid="approval-above-limit">
                {limit === null ? t("noLimit") : t("aboveLimit", { limit: peso(limit) })}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {aboveLimit ? (
                <>
                  <Button disabled>{declineRec ? t("confirmDeclineRec") : t("approve")}</Button>
                  {declineRec ? null : (
                    <Button variant="outline" disabled>
                      {t("decline")}
                    </Button>
                  )}
                  <Button variant="outline" disabled>
                    {t("return")}
                  </Button>
                </>
              ) : declineRec ? (
                // The officer recommended a decline: the approver confirms it (with the
                // officer's reason code) or returns it, as in the prototype's "Confirm decline".
                <>
                  <ReasonDialog
                    applicationId={a.id}
                    action="approve"
                    confirmsDecline={{ name: a.applicant.name, code: r.reason.code }}
                  />
                  <ReasonDialog applicationId={a.id} action="return" />
                </>
              ) : (
                <>
                  <ReasonDialog applicationId={a.id} action="approve" />
                  <ReasonDialog applicationId={a.id} action="decline" />
                  <ReasonDialog applicationId={a.id} action="return" />
                </>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="approval-waiting">
            {t("waiting")}
          </p>
        )
      }
    />
  );
}

type ApprovalAction = "approve" | "decline" | "return";

/**
 * Approve, Decline or Return to officer: the button opens a modal for the reason. The reason is
 * optional to approve and required to decline or return (a reason for return stays with the round).
 */
function ReasonDialog({
  applicationId,
  action,
  confirmsDecline,
}: {
  applicationId: string;
  action: ApprovalAction;
  /** Approving a decline recommendation: shown as "Confirm decline" with the officer's code. */
  confirmsDecline?: { name: string; code: string };
}) {
  const t = useTranslations("applications.nextStep.approval");
  const tc = useTranslations("applications.nextStep");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(false);
  const required = action !== "approve";
  const save = useStep(() => decideApproval(applicationId, action, reason.trim()));
  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setReason("");
      setError(false);
    }
  };
  const copy = {
    approve: confirmsDecline
      ? {
          title: t("confirmDeclineRecTitle"),
          description: t("confirmDeclineRecDescription", confirmsDecline),
        }
      : { title: t("confirmApprove"), description: t("confirmApproveDescription") },
    decline: { title: t("confirmDecline"), description: t("confirmDeclineDescription") },
    return: { title: t("confirmReturn"), description: t("confirmReturnDescription") },
  }[action];
  const fieldId = `approval-reason-${action}`;
  const label = confirmsDecline ? t("confirmDeclineRec") : t(action);

  return (
    <AlertDialog open={open} onOpenChange={reset}>
      <AlertDialogTrigger asChild>
        <Button variant={action === "approve" ? "default" : "outline"}>{label}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={FORM_DIALOG}>
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor={fieldId}>
            {required ? t("reasonRequired") : t("reasonOptional")}
          </FieldLabel>
          <Input
            id={fieldId}
            value={reason}
            maxLength={500}
            autoFocus
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setReason(e.target.value);
              setError(false);
            }}
          />
          {error ? <FieldError>{t("noteRequired")}</FieldError> : null}
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={save.isPending}>{tc("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={save.isPending}
            onClick={(event) => {
              // Stay open while saving, or until a required reason is given.
              event.preventDefault();
              if (required && !reason.trim()) {
                setError(true);
                return;
              }
              save.mutate(undefined, { onSuccess: (result) => result.ok && reset(false) });
            }}
          >
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
