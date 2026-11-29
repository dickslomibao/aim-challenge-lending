"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch, type FieldPath } from "react-hook-form";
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
} from "@whitebank/ui/components/alert-dialog";
import { Button } from "@whitebank/ui/components/button";
import { Checkbox } from "@whitebank/ui/components/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@whitebank/ui/components/field";
import { Input } from "@whitebank/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@whitebank/ui/components/sheet";
import { Skeleton } from "@whitebank/ui/components/skeleton";

import { productsQuery } from "@/features/products/queries";
import { usePeso } from "@/lib/money/format";
import { formatAmountInput, parseAmountInput } from "@/lib/money/money";
import { useCan } from "@/lib/session/provider";

import { createApplication } from "../actions";
import { applicationsKeys } from "../api";
import { applicantsQuery } from "../queries";
import {
  apiErrorKeys,
  makeApplicationFormSchema,
  type ApplicationFormErrorKey,
  type ApplicationFormInput,
  type ApplicationFormValues,
} from "../schema";
import { LoadError, NoAccess } from "./access-states";

/** Version of the terms the consent refers to; the API stores the same version. */
const TERMS_VERSION = "v3.2";

const blank: ApplicationFormInput = {
  applicantId: "",
  productCode: "PL",
  amount: null,
  tenorMonths: "",
  purpose: "",
  monthlyIncome: null,
  consents: { creditCheck: false, dataProcessing: false, terms: false },
};

const consentKeys = ["creditCheck", "dataProcessing", "terms"] as const;

/**
 * New application, as a side sheet over the current page: capture, confirm, submit; the API
 * decides at once, the sheet closes and the Applications list shows the new case. Closing it
 * discards the form; each opening starts a new one (and a new submit key): the content unmounts.
 */
export function NewApplicationSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("applications.form");
  const canCreate = useCan("application.create");
  const close = () => onOpenChange(false);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader className="border-b">
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">
          {canCreate ? <FormLoader onClose={close} /> : <NoAccess kind="create" />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function FormLoader({ onClose }: { onClose: () => void }) {
  const applicants = useQuery(applicantsQuery);
  const products = useQuery(productsQuery);
  if (applicants.isError || products.isError)
    return (
      <LoadError
        onRetry={() => {
          void applicants.refetch();
          void products.refetch();
        }}
      />
    );
  if (!applicants.data || !products.data) return <Skeleton className="h-96 w-full" aria-busy />;
  return (
    <ApplicationForm applicants={applicants.data} products={products.data} onClose={onClose} />
  );
}

function ApplicationForm({
  applicants,
  products,
  onClose,
}: {
  onClose: () => void;
  applicants: { id: string; name: string; dateOfBirth: string; employer: string }[];
  products: {
    code: string;
    name: string;
    minAmount: string;
    maxAmount: string;
    minTenorMonths: number;
    maxTenorMonths: number;
  }[];
}) {
  const t = useTranslations("applications.form");
  const ts = useTranslations("applications.status");
  const peso = usePeso();
  const router = useRouter();
  const queryClient = useQueryClient();
  // One key per form: a retry after a dropped response returns the same application.
  const [submitKey] = useState(() => crypto.randomUUID());
  const [pending, setPending] = useState<ApplicationFormValues | null>(null);

  const [productCode, setProductCode] = useState(blank.productCode);
  const product = products.find((p) => p.code === productCode) ?? null;
  const schema = useMemo(() => makeApplicationFormSchema(product), [product]);

  const form = useForm<ApplicationFormInput, unknown, ApplicationFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...blank, productCode: product?.code ?? "" },
  });
  const applicantId = useWatch({ control: form.control, name: "applicantId" });
  const applicant = applicants.find((a) => a.id === applicantId);

  const submit = useMutation({
    mutationFn: (values: ApplicationFormValues) => createApplication(values, submitKey),
    onSuccess: (result) => {
      setPending(null);
      if (result.ok) {
        // Go to the refreshed list (from any page); the toast names the new case and its decision.
        void queryClient.invalidateQueries({ queryKey: applicationsKeys.all });
        onClose();
        router.push("/applications");
        toast.success(
          t("toast.created", { reference: result.reference, status: ts(result.status) }),
        );
        return;
      }
      if (result.reason === "validation") {
        for (const { field, code } of result.fieldErrors ?? []) {
          const key = apiErrorKeys[code];
          if (key)
            form.setError(
              field as FieldPath<ApplicationFormInput>,
              { message: key },
              { shouldFocus: true },
            );
        }
        return;
      }
      toast.error(
        result.reason === "forbidden"
          ? t("toast.forbidden")
          : result.reason === "conflict"
            ? t("toast.conflict")
            : t("toast.failed"),
      );
    },
    onError: () => {
      setPending(null);
      toast.error(t("toast.failed"));
    },
  });

  const limits = product
    ? {
        min: peso(product.minAmount),
        max: peso(product.maxAmount),
        minTenor: product.minTenorMonths,
        maxTenor: product.maxTenorMonths,
      }
    : null;
  const errorText = (message?: string) => {
    if (!message) return undefined;
    const key = message as ApplicationFormErrorKey;
    const text =
      key === "amountOutOfRange"
        ? t("errors.amountOutOfRange", { min: limits?.min ?? "", max: limits?.max ?? "" })
        : key === "tenorOutOfRange"
          ? t("errors.tenorOutOfRange", { min: limits?.minTenor ?? 0, max: limits?.maxTenor ?? 0 })
          : t(`errors.${key}`);
    return [{ message: text }];
  };

  return (
    <>
      <form
        noValidate
        aria-label={t("title")}
        className="flex flex-col gap-6"
        onSubmit={form.handleSubmit((values) => setPending(values))}
      >
        <section className="flex flex-col gap-4 border-b pb-6">
          <h2 className="font-semibold">{t("customerSection")}</h2>
          <Controller
            control={form.control}
            name="applicantId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="app-applicant">{t("applicant")}</FieldLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="app-applicant" aria-invalid={fieldState.invalid}>
                    <SelectValue placeholder={t("applicantPlaceholder")}>
                      {applicant?.name ?? null}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {applicants.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {applicant ? (
                  <FieldDescription>
                    {t("applicantDetails", {
                      dateOfBirth: applicant.dateOfBirth,
                      employer: applicant.employer,
                    })}
                  </FieldDescription>
                ) : null}
                <FieldError errors={errorText(fieldState.error?.message)} />
              </Field>
            )}
          />
        </section>

        <section className="flex flex-col gap-4 border-b pb-6">
          <h2 className="font-semibold">{t("loanSection")}</h2>
          <FieldGroup>
            <Controller
              control={form.control}
              name="productCode"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="app-product">{t("product")}</FieldLabel>
                  <Select
                    value={field.value}
                    onValueChange={(code) => {
                      field.onChange(code);
                      setProductCode(code);
                    }}
                  >
                    <SelectTrigger id="app-product" aria-invalid={fieldState.invalid}>
                      <SelectValue>{product?.name ?? null}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.code} value={p.code}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={errorText(fieldState.error?.message)} />
                </Field>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="amount"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="app-amount">{t("amount")}</FieldLabel>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
                        ₱
                      </span>
                      <Input
                        id="app-amount"
                        inputMode="decimal"
                        className="pl-6 tabular-nums"
                        value={formatAmountInput(field.value ?? null)}
                        onChange={(e) => field.onChange(parseAmountInput(e.target.value))}
                        onBlur={field.onBlur}
                        aria-invalid={fieldState.invalid}
                      />
                    </div>
                    {limits ? (
                      <FieldDescription>
                        {t("amountHint", { min: limits.min, max: limits.max })}
                      </FieldDescription>
                    ) : null}
                    <FieldError errors={errorText(fieldState.error?.message)} />
                  </Field>
                )}
              />
              <Field data-invalid={!!form.formState.errors.tenorMonths}>
                <FieldLabel htmlFor="app-tenor">{t("tenor")}</FieldLabel>
                <Input
                  id="app-tenor"
                  inputMode="numeric"
                  className="tabular-nums"
                  {...form.register("tenorMonths")}
                  aria-invalid={!!form.formState.errors.tenorMonths}
                />
                {limits ? (
                  <FieldDescription>
                    {t("tenorHint", { min: limits.minTenor, max: limits.maxTenor })}
                  </FieldDescription>
                ) : null}
                <FieldError errors={errorText(form.formState.errors.tenorMonths?.message)} />
              </Field>
            </div>
            <Field data-invalid={!!form.formState.errors.purpose}>
              <FieldLabel htmlFor="app-purpose">{t("purpose")}</FieldLabel>
              <Input
                id="app-purpose"
                autoComplete="off"
                {...form.register("purpose")}
                aria-invalid={!!form.formState.errors.purpose}
              />
              <FieldError errors={errorText(form.formState.errors.purpose?.message)} />
            </Field>
            <Controller
              control={form.control}
              name="monthlyIncome"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="app-income">{t("income")}</FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
                      ₱
                    </span>
                    <Input
                      id="app-income"
                      inputMode="decimal"
                      className="pl-6 tabular-nums"
                      value={formatAmountInput(field.value ?? null)}
                      onChange={(e) => field.onChange(parseAmountInput(e.target.value))}
                      onBlur={field.onBlur}
                      aria-invalid={fieldState.invalid}
                    />
                  </div>
                  <FieldDescription>{t("incomeHint")}</FieldDescription>
                  <FieldError errors={errorText(fieldState.error?.message)} />
                </Field>
              )}
            />
          </FieldGroup>
        </section>

        <section className="flex flex-col gap-3">
          <div className="space-y-1">
            <h2 className="font-semibold">{t("consentSection")}</h2>
            <p className="text-sm text-muted-foreground">{t("consentHint")}</p>
          </div>
          {consentKeys.map((key) => (
            <Controller
              key={key}
              control={form.control}
              name={`consents.${key}`}
              render={({ field, fieldState }) => (
                <Field orientation="horizontal" data-invalid={fieldState.invalid}>
                  <Checkbox
                    id={`app-consent-${key}`}
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                    aria-invalid={fieldState.invalid}
                  />
                  <div className="space-y-1">
                    <FieldLabel htmlFor={`app-consent-${key}`} className="font-normal">
                      {t(`consents.${key}`, { version: TERMS_VERSION })}
                    </FieldLabel>
                    <FieldError errors={errorText(fieldState.error?.message)} />
                  </div>
                </Field>
              )}
            />
          ))}
        </section>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={submit.isPending}>
            {submit.isPending ? t("submitting") : t("submit")}
          </Button>
        </div>
      </form>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && !submit.isPending) setPending(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {pending
                ? t("confirm.description", {
                    applicant: applicants.find((a) => a.id === pending.applicantId)?.name ?? "",
                    amount: pending.amount ? peso(pending.amount) : "",
                    months: pending.tenorMonths,
                  })
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submit.isPending}>{t("confirm.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={submit.isPending}
              onClick={(event) => {
                // Keep the dialog open while the decision runs; it closes on the result.
                event.preventDefault();
                if (pending) submit.mutate(pending);
              }}
            >
              {submit.isPending ? t("submitting") : t("confirm.action")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
