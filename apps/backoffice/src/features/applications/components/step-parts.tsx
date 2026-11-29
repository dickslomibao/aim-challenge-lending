"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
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

import { applicationsKeys } from "../api";
import type { StepResult } from "../types";

/** Shared pieces of the application page's next-step panels. */

/**
 * Form modals: one column pinned to the modal's width (so a long option or label cannot push
 * fields past the edge) and wider than the default confirmation size.
 */
export const FORM_DIALOG = "grid-cols-[minmax(0,1fr)] data-[size=default]:sm:max-w-lg";

export function useWhen() {
  const format = useFormatter();
  return (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Manila",
    });
}

export function Facts({ rows, testId }: { rows: [string, ReactNode][]; testId?: string }) {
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

/** Runs a step, refreshes the application on success, and shows a toast either way. */
export function useStep(run: () => Promise<StepResult>, onFieldErrors?: (codes: string[]) => void) {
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

export function Confirm({
  trigger,
  title,
  description,
  action,
  pending,
  onConfirm,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description: string;
  action: string;
  pending: boolean;
  onConfirm: () => void;
  /** Extra content under the description, e.g. a masked account. */
  children?: ReactNode;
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
        {children}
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

/**
 * Two columns for every next step: what to look at on the left, what to do on the right; stacked
 * on narrow screens, actions below.
 */
export function StepColumns({
  context,
  actions,
  title,
  description,
}: {
  context: ReactNode;
  actions: ReactNode;
  /** Heading of the action side: what this step asks for. */
  title: string;
  /**
   * One line under the heading for the person who acts. Left out for others, whose "waiting
   * for…" note already says who acts.
   */
  description?: string;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4" data-testid="step-context">
        {context}
      </div>
      <div
        className="flex min-w-0 flex-col gap-4 lg:border-l lg:pl-6 lg:[&>section:first-child]:border-t-0 lg:[&>section:first-child]:pt-0"
        data-testid="step-actions"
      >
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">{title}</h3>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {actions}
      </div>
    </div>
  );
}

/**
 * An account number masked to its last four digits (****7890), with an eye button to show it in
 * full while checking it, and hide it again.
 */
export function MaskedAccount({ label, account }: { label: string; account: string }) {
  const t = useTranslations("applications.nextStep.account");
  const [shown, setShown] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-mono text-sm tabular-nums" data-testid="masked-account">
          {shown ? account : maskAccount(account)}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={shown ? t("hide") : t("show")}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
      >
        {shown ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
      </Button>
    </div>
  );
}

/** An account number with only its last four digits: ****7890. */
export const maskAccount = (account: string) => `****${account.slice(-4)}`;

/** Inline masked account (for fact lists), with an eye button to show it in full. */
export function RevealAccount({ account }: { account: string }) {
  const t = useTranslations("applications.nextStep.account");
  const [shown, setShown] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono" data-testid="masked-account">
        {shown ? account : maskAccount(account)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={shown ? t("hide") : t("show")}
        aria-pressed={shown}
        onClick={(event) => {
          // Inside a clickable row, showing the number must not open the row.
          event.stopPropagation();
          setShown((v) => !v);
        }}
      >
        {shown ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />}
      </Button>
    </span>
  );
}
