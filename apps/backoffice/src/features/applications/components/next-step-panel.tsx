"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";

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
import { Field, FieldDescription, FieldLabel } from "@whitebank/ui/components/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";

import { usePeso } from "@/lib/money/format";
import { useCan, useSession } from "@/lib/session/provider";

import { releaseBooking, requestBooking, sendForSignature } from "../actions";
import { ApprovalStep, ReviewStep } from "./review-steps";
import {
  Confirm,
  FORM_DIALOG,
  Facts,
  MaskedAccount,
  RevealAccount,
  StepColumns,
  useStep,
  useWhen,
} from "./step-parts";
import {
  signatureChannels,
  type ApplicationDetail,
  type Disclosure,
  type SignatureChannel,
} from "../types";

/**
 * F1 steps 4–6 on the application page: what happens next and, when the signed-in user may do
 * it, the action (spec "Booking pages"). Hiding is UX only; the API checks every call.
 */
export function NextStepPanel({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const shown =
    a.status === "approved"
      ? a.offer !== null
      : [
          "referred",
          "recommended",
          "signed",
          "booking_requested",
          "booking_failed",
          "booked",
        ].includes(a.status);
  if (!shown) return null;
  // Once disbursed nothing is left to do here; the panel just shows the loan.
  const title = a.status === "booked" ? t("doneTitle") : t("title");
  return (
    <section
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card shadow-xs p-5"
      aria-label={title}
      data-testid="next-step"
    >
      <h2 className="font-semibold">{title}</h2>
      <StepBody application={a} />
    </section>
  );
}

function StepBody({ application: a }: { application: ApplicationDetail }) {
  switch (a.status) {
    case "referred":
      return <ReviewStep application={a} />;
    case "recommended":
      return <ApprovalStep application={a} />;
    case "approved":
      return a.offer ? <SignStep application={a} offer={a.offer} /> : null;
    case "signed":
      return <RequestStep application={a} />;
    case "booking_requested":
    case "booking_failed":
      return <ReleaseStep application={a} />;
    case "booked":
      return <BookedStep application={a} />;
    default:
      return null;
  }
}

function DisclosureFacts({ d, testId }: { d: Disclosure; testId: string }) {
  const t = useTranslations("applications.nextStep.disclosure");
  const ta = useTranslations("applications");
  const peso = usePeso();
  return (
    <Facts
      testId={testId}
      rows={[
        [t("amount"), peso(d.amount)],
        [t("tenor"), ta("tenorMonths", { months: d.tenorMonths })],
        [t("rate"), t("ratePerMonth", { rate: d.rate })],
        [t("monthlyPayment"), peso(d.monthlyPayment)],
        [t("totalInterest"), peso(d.totalInterest)],
        [t("totalRepayable"), peso(d.totalRepayable)],
        [t("terms"), d.termsVersion],
      ]}
    />
  );
}

function SignStep({
  application: a,
  offer,
}: {
  application: ApplicationDetail;
  offer: Disclosure;
}) {
  const t = useTranslations("applications.nextStep");
  const canSend = useCan("application.create");
  return (
    <StepColumns
      title={t("actionsHeader.sign.title")}
      description={canSend ? t("actionsHeader.sign.description") : undefined}
      context={<DisclosureFacts d={offer} testId="disclosure" />}
      actions={
        <>
          {/* Sending is automatic on approval; an approved case here means that send failed. */}
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border bg-warning-soft px-4 py-3 text-sm text-warning"
            data-testid="sign-failed"
          >
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{t("sign.failed", { name: a.applicant.name })}</p>
          </div>
          {canSend ? (
            <SignDialog application={a} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("sign.waiting")}</p>
          )}
        </>
      }
    />
  );
}

/**
 * Send for e-signature in a modal: pick how it reaches the borrower (email link, SMS link or in
 * branch), see where it goes, then send. Each opening starts from the email link.
 */
function SignDialog({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const tc = useTranslations("applications.channels");
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<SignatureChannel>("email");
  const send = useStep(() => sendForSignature(a.id, channel));
  const to =
    channel === "email" ? a.applicant.email : channel === "sms" ? a.applicant.mobile : null;
  const reset = (next: boolean) => {
    setOpen(next);
    if (!next) setChannel("email");
  };
  return (
    <AlertDialog open={open} onOpenChange={reset}>
      <AlertDialogTrigger asChild>
        <Button className="w-fit">{t("sign.retry")}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={FORM_DIALOG}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("sign.retryTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("sign.confirmDescription", {
              name: a.applicant.name,
              channel: to ? `${tc(channel)}, ${to}` : tc(channel),
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field>
          <FieldLabel htmlFor="signature-channel">{t("sign.channel")}</FieldLabel>
          <Select value={channel} onValueChange={(v) => setChannel(v as SignatureChannel)}>
            <SelectTrigger id="signature-channel" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            {/* Opens below the field at its width, instead of over the modal. */}
            <SelectContent position="popper" className="w-(--radix-select-trigger-width)">
              {signatureChannels.map((c) => (
                <SelectItem key={c} value={c}>
                  {tc(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription data-testid="signature-destination">
            {t(`sign.to.${channel}`, { to: to ?? "—" })}
          </FieldDescription>
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={send.isPending}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={send.isPending}
            onClick={(event) => {
              // Stay open while sending; close once the API accepts it.
              event.preventDefault();
              send.mutate(undefined, { onSuccess: (result) => result.ok && reset(false) });
            }}
          >
            {send.isPending ? t("sign.sending") : t("sign.retry")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AgreementFacts({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep.agreement");
  const tc = useTranslations("applications.channels");
  const when = useWhen();
  if (!a.agreement) return null;
  return (
    <Facts
      testId="agreement"
      rows={[
        [t("signedBy"), t("borrower", { name: a.applicant.name })],
        [t("signedAt"), when(a.agreement.signedAt)],
        [t("envelope"), a.agreement.envelopeId],
        [t("certificate"), a.agreement.certificate],
        [t("sentBy"), a.agreement.sentBy?.name ?? t("sentAutomatically")],
        ...(a.agreement.channel
          ? ([
              [
                t("sentVia"),
                a.agreement.sentTo
                  ? `${tc(a.agreement.channel)} · ${a.agreement.sentTo}`
                  : tc(a.agreement.channel),
              ],
            ] as [string, ReactNode][])
          : []),
      ]}
    />
  );
}

function RequestStep({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const canRequest = useCan("booking.create");
  const hasAccount = Boolean(a.applicant.disbursementAccount);
  const checklist = [t("request.checkApproved"), t("request.checkSigned"), t("request.checkTerms")];

  return (
    <StepColumns
      title={t("actionsHeader.request.title")}
      description={canRequest && hasAccount ? t("actionsHeader.request.description") : undefined}
      context={
        <>
          <p className="text-sm text-muted-foreground">{t("request.intro")}</p>
          <AgreementFacts application={a} />
        </>
      }
      actions={
        <>
          <ul className="flex flex-col gap-1.5 text-sm" aria-label={t("request.checklist")}>
            {checklist.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CircleCheckIcon className="size-4 text-success" aria-hidden />
                {item}
              </li>
            ))}
            <li className="flex items-center gap-2" data-testid="check-account">
              {hasAccount ? (
                <CircleCheckIcon className="size-4 text-success" aria-hidden />
              ) : (
                <TriangleAlertIcon className="size-4 text-warning" aria-hidden />
              )}
              {hasAccount ? t("request.checkAccount") : t("request.noAccount")}
            </li>
          </ul>
          {canRequest && hasAccount ? (
            <RequestDialog application={a} />
          ) : (
            <p className="text-sm text-muted-foreground">{t("request.waiting")}</p>
          )}
        </>
      }
    />
  );
}

/** Request booking in a modal: a confirmation, paid out to the account the borrower chose. */
function RequestDialog({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const peso = usePeso();
  const [open, setOpen] = useState(false);
  const request = useStep(() => requestBooking(a.id));
  const account = a.applicant.disbursementAccount;
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button className="w-fit">{t("request.action")}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={FORM_DIALOG}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("request.confirmTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("request.confirmDescription", {
              amount: peso(a.agreement?.disclosure.amount ?? a.amount),
              name: a.applicant.name,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {account ? <MaskedAccount label={t("booking.account")} account={account} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={request.isPending}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={request.isPending}
            onClick={(event) => {
              // Stay open while requesting; close once the API accepts it.
              event.preventDefault();
              request.mutate(undefined, { onSuccess: (result) => result.ok && setOpen(false) });
            }}
          >
            {request.isPending ? t("request.sending") : t("request.action")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ReleaseStep({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const canCheck = useCan("booking.check");
  const me = useSession();
  const when = useWhen();
  const release = useStep(() => releaseBooking(a.id));
  const b = a.booking;
  if (!b) return null;
  const failed = a.status === "booking_failed";
  const isMaker = me?.id === b.requestedBy.id;

  return (
    <StepColumns
      title={t(failed ? "actionsHeader.releaseFailed.title" : "actionsHeader.release.title")}
      description={
        canCheck && !isMaker
          ? t(
              failed
                ? "actionsHeader.releaseFailed.description"
                : "actionsHeader.release.description",
            )
          : undefined
      }
      context={
        <>
          {failed ? null : <p className="text-sm text-muted-foreground">{t("release.intro")}</p>}
          <Facts
            testId="booking"
            rows={[
              [t("booking.requestedBy"), `${b.requestedBy.name} · ${when(b.requestedAt)}`],
              [
                t("booking.account"),
                <RevealAccount key="account" account={b.disbursementAccount} />,
              ],
              ...(b.coreAccountNumber
                ? ([[t("booking.coreAccount"), b.coreAccountNumber]] as [string, ReactNode][])
                : []),
            ]}
          />
        </>
      }
      actions={
        <>
          {failed ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border bg-destructive/10 px-4 py-3 text-sm text-destructive"
              data-testid="booking-failed"
            >
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>{t(`release.failed.${b.failureReason ?? "outage"}`)}</p>
            </div>
          ) : null}
          {isMaker ? (
            <p className="text-sm text-muted-foreground" data-testid="maker-note">
              {t("release.makerNote")}
            </p>
          ) : canCheck ? (
            <Confirm
              trigger={
                <Button className="w-fit" disabled={release.isPending}>
                  {release.isPending
                    ? t("release.sending")
                    : failed
                      ? t("release.retry")
                      : t("release.action")}
                </Button>
              }
              title={t("release.confirmTitle")}
              description={t("release.confirmDescription")}
              action={failed ? t("release.retry") : t("release.action")}
              pending={release.isPending}
              onConfirm={() => release.mutate()}
            >
              <MaskedAccount label={t("booking.account")} account={b.disbursementAccount} />
            </Confirm>
          ) : (
            <p className="text-sm text-muted-foreground">{t("release.waiting")}</p>
          )}
        </>
      }
    />
  );
}

function BookedStep({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const peso = usePeso();
  const when = useWhen();
  const b = a.booking;
  if (!b) return null;
  return (
    <StepColumns
      title={t("actionsHeader.booked.title")}
      description={t("actionsHeader.booked.description")}
      context={
        <>
          <p className="flex items-center gap-2 text-sm font-medium text-success">
            <CircleCheckIcon className="size-4" aria-hidden />
            {t("booked.intro", { amount: peso(a.agreement?.disclosure.amount ?? a.amount) })}
          </p>
          <Facts
            testId="booked"
            rows={[
              [t("booking.coreAccount"), b.coreAccountNumber ?? "—"],
              [t("booking.disbursement"), b.disbursementReference ?? "—"],
              [
                t("booking.account"),
                <RevealAccount key="account" account={b.disbursementAccount} />,
              ],
              [t("booking.requestedBy"), b.requestedBy.name],
              [t("booking.checkedBy"), b.checkedBy?.name ?? "—"],
              [t("booking.bookedAt"), b.bookedAt ? when(b.bookedAt) : "—"],
            ]}
          />
        </>
      }
      // Nothing left to do once disbursed: the right side shows the signed terms.
      actions={
        a.agreement ? <DisclosureFacts d={a.agreement.disclosure} testId="signed-terms" /> : null
      }
    />
  );
}
