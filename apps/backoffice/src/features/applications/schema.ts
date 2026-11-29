import { z } from "zod";

import { isAmountInRange } from "@/lib/money/money";

/** Product limits the form checks before sending; the API stays the authority. */
export type FormLimits = {
  minAmount: string;
  maxAmount: string;
  minTenorMonths: number;
  maxTenorMonths: number;
};

export const applicationFormErrorKeys = [
  "required",
  "amountOutOfRange",
  "amountInvalid",
  "tenorOutOfRange",
  "incomeNotPositive",
  "purposeTooLong",
  "consentRequired",
  "applicantUnknown",
  "productUnknown",
] as const;
export type ApplicationFormErrorKey = (typeof applicationFormErrorKeys)[number];

/** API field error codes → form message keys (ADR-003 R2). */
export const apiErrorKeys: Record<string, ApplicationFormErrorKey> = {
  required: "required",
  amount_invalid: "amountInvalid",
  amount_out_of_range: "amountOutOfRange",
  tenor_invalid: "tenorOutOfRange",
  tenor_out_of_range: "tenorOutOfRange",
  income_invalid: "incomeNotPositive",
  income_not_positive: "incomeNotPositive",
  purpose_invalid: "required",
  purpose_too_long: "purposeTooLong",
  consent_required: "consentRequired",
  applicant_unknown: "applicantUnknown",
  product_unknown: "productUnknown",
};

/**
 * New application form. Messages are keys under `applications.form.errors`. Amounts stay
 * decimal strings; tenor is typed as text and checked as a whole number of months.
 */
export function makeApplicationFormSchema(limits: FormLimits | null) {
  return z
    .object({
      applicantId: z.string().min(1, "required"),
      productCode: z.string().min(1, "required"),
      amount: z.string().nullable(),
      tenorMonths: z.string().trim(),
      purpose: z.string().trim().min(1, "required").max(120, "purposeTooLong"),
      monthlyIncome: z.string().nullable(),
      consents: z.object({
        creditCheck: z.boolean(),
        dataProcessing: z.boolean(),
        terms: z.boolean(),
      }),
    })
    .superRefine((v, ctx) => {
      const issue = (path: (string | number)[], message: ApplicationFormErrorKey) =>
        ctx.addIssue({ code: "custom", path, message });
      if (v.amount === null) issue(["amount"], "required");
      else if (limits && !isAmountInRange(v.amount, limits.minAmount, limits.maxAmount))
        issue(["amount"], "amountOutOfRange");

      const tenor = Number(v.tenorMonths);
      if (v.tenorMonths === "") issue(["tenorMonths"], "required");
      else if (
        !Number.isInteger(tenor) ||
        (limits && (tenor < limits.minTenorMonths || tenor > limits.maxTenorMonths))
      )
        issue(["tenorMonths"], "tenorOutOfRange");

      if (v.monthlyIncome === null) issue(["monthlyIncome"], "required");
      else if (!isAmountInRange(v.monthlyIncome, "0.01", "99999999.99"))
        issue(["monthlyIncome"], "incomeNotPositive");

      for (const key of ["creditCheck", "dataProcessing", "terms"] as const)
        if (!v.consents[key]) issue(["consents", key], "consentRequired");
    })
    .transform((v) => ({ ...v, tenorMonths: Number(v.tenorMonths) }));
}

export type ApplicationFormInput = z.input<ReturnType<typeof makeApplicationFormSchema>>;
export type ApplicationFormValues = z.output<ReturnType<typeof makeApplicationFormSchema>>;
