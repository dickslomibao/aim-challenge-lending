"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { CircleCheckIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";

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
import { useCan, useSession } from "@/lib/session/provider";

import { releaseBooking, requestBooking, sendForSignature } from "../actions";
import { applicationsKeys } from "../api";
import {
  signatureChannels,
  type ApplicationDetail,
  type Disclosure,
  type SignatureChannel,
  type StepResult,
} from "../types";

const ACCOUNT = /^\d{10,16}$/;

/**
 * F1 steps 4–6 on the application page: what happens next and, when the signed-in user may do
 * it, the action (spec "Booking pages"). Hiding is UX only; the API checks every call.
 */
export function NextStepPanel({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const shown =
    a.status === "approved"
      ? a.offer !== null
      : ["signed", "booking_requested", "booking_failed", "booked"].includes(a.status);
  if (!shown) return null;
  // Once disbursed nothing is left to do here; the panel just shows the loan.
  const title = a.status === "booked" ? t("doneTitle") : t("title");
  return (
    <section
      className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5"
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

function useWhen() {
  const format = useFormatter();
  return (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila",
    });
}

function Facts({ rows, testId }: { rows: [string, ReactNode][]; testId?: string }) {
  return (
    <dl
      className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)]"
      data-testid={testId}
    >
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 font-medium break-words tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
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

/** Runs a step, refreshes the application on success, and shows a toast either way. */
function useStep(run: () => Promise<StepResult>, onFieldErrors?: (codes: string[]) => void) {
  const t = useTranslations("applications.nextStep.toast");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: applicationsKeys.all });
      if (result.ok) return;
      if (result.reason === "validation" && onFieldErrors) {
        onFieldErrors(result.fieldErrors?.map((e) => e.code) ?? []);
        return;
      }
      toast.error(t(result.reason));
    },
    onError: () => toast.error(t("unknown")),
  });
}

function Confirm({
  trigger,
  title,
  description,
  action,
  pending,
  onConfirm,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  action: string;
  pending: boolean;
  onConfirm: () => void;
}) {
  const t = useTranslations("applications.nextStep");
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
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
  const tc = useTranslations("applications.channels");
  const canSend = useCan("application.create");
  const [channel, setChannel] = useState<SignatureChannel>("email");
  const send = useStep(() => sendForSignature(a.id, channel));
  const to =
    channel === "email" ? a.applicant.email : channel === "sms" ? a.applicant.mobile : null;
  return (
    <>
      <p className="text-sm text-muted-foreground">{t("sign.intro", { name: a.applicant.name })}</p>
      <DisclosureFacts d={offer} testId="disclosure" />
      {canSend ? (
        <Field className="max-w-sm">
          <FieldLabel htmlFor="signature-channel">{t("sign.channel")}</FieldLabel>
          <Select value={channel} onValueChange={(v) => setChannel(v as SignatureChannel)}>
            <SelectTrigger id="signature-channel" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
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
      ) : null}
      {canSend ? (
        <Confirm
          trigger={
            <Button className="w-fit" disabled={send.isPending}>
              {send.isPending ? t("sign.sending") : t("sign.action")}
            </Button>
          }
          title={t("sign.confirmTitle")}
          description={t("sign.confirmDescription", {
            name: a.applicant.name,
            channel: to ? `${tc(channel)}, ${to}` : tc(channel),
          })}
          action={t("sign.action")}
          pending={send.isPending}
          onConfirm={() => send.mutate()}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t("sign.waiting")}</p>
      )}
    </>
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
        [t("sentBy"), a.agreement.sentBy.name],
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
  const [account, setAccount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const request = useStep(
    () => requestBooking(a.id, account),
    (codes) => setError(codes.includes("required") ? "required" : "account_invalid"),
  );
  const checklist = [t("request.checkApproved"), t("request.checkSigned"), t("request.checkTerms")];

  return (
    <>
      <p className="text-sm text-muted-foreground">{t("request.intro")}</p>
      <AgreementFacts application={a} />
      <ul className="flex flex-col gap-1.5 text-sm" aria-label={t("request.checklist")}>
        {checklist.map((item) => (
          <li key={item} className="flex items-center gap-2">
            <CircleCheckIcon className="size-4 text-success" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
      {canRequest ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => event.preventDefault()}
          noValidate
        >
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="disbursement-account">{t("request.account")}</FieldLabel>
            <Input
              id="disbursement-account"
              inputMode="numeric"
              autoComplete="off"
              value={account}
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setAccount(event.target.value.trim());
                setError(null);
              }}
            />
            {error ? (
              <FieldError>
                {t(`request.errors.${error === "required" ? "required" : "invalid"}`)}
              </FieldError>
            ) : (
              <FieldDescription>{t("request.accountHint")}</FieldDescription>
            )}
          </Field>
          {ACCOUNT.test(account) ? (
            <Confirm
              trigger={
                <Button className="w-fit" disabled={request.isPending}>
                  {request.isPending ? t("request.sending") : t("request.action")}
                </Button>
              }
              title={t("request.confirmTitle")}
              description={t("request.confirmDescription", { account })}
              action={t("request.action")}
              pending={request.isPending}
              onConfirm={() => request.mutate()}
            />
          ) : (
            <Button
              className="w-fit"
              type="button"
              onClick={() => setError(account ? "account_invalid" : "required")}
            >
              {t("request.action")}
            </Button>
          )}
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">{t("request.waiting")}</p>
      )}
    </>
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
      ) : (
        <p className="text-sm text-muted-foreground">{t("release.intro")}</p>
      )}
      <Facts
        testId="booking"
        rows={[
          [t("booking.requestedBy"), `${b.requestedBy.name} · ${when(b.requestedAt)}`],
          [t("booking.account"), b.disbursementAccount],
          ...(b.coreAccountNumber
            ? ([[t("booking.coreAccount"), b.coreAccountNumber]] as [string, ReactNode][])
            : []),
        ]}
      />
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
          description={t("release.confirmDescription", { account: b.disbursementAccount })}
          action={failed ? t("release.retry") : t("release.action")}
          pending={release.isPending}
          onConfirm={() => release.mutate()}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t("release.waiting")}</p>
      )}
    </>
  );
}

function BookedStep({ application: a }: { application: ApplicationDetail }) {
  const t = useTranslations("applications.nextStep");
  const peso = usePeso();
  const when = useWhen();
  const b = a.booking;
  if (!b) return null;
  return (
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
          [t("booking.account"), b.disbursementAccount],
          [t("booking.requestedBy"), b.requestedBy.name],
          [t("booking.checkedBy"), b.checkedBy?.name ?? "—"],
          [t("booking.bookedAt"), b.bookedAt ? when(b.bookedAt) : "—"],
        ]}
      />
      {a.agreement ? <DisclosureFacts d={a.agreement.disclosure} testId="signed-terms" /> : null}
    </>
  );
}
