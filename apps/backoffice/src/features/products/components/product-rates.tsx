"use client";

import { useTranslations } from "next-intl";

import { riskGrades, type LoanProduct } from "../types";

/** One product's monthly add-on rate per risk grade, lowest risk first. */
export function ProductRates({ product }: { product: LoanProduct }) {
  const t = useTranslations("products.rates");

  return (
    <section
      aria-labelledby={`rates-${product.code}`}
      data-testid={`rates-${product.code}`}
      className="space-y-4 rounded-xl border bg-card shadow-xs p-5"
    >
      <div className="space-y-1">
        <h2 id={`rates-${product.code}`} className="font-semibold">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("description", { product: product.name })}
        </p>
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {riskGrades.map((grade) => (
          <li
            key={grade}
            data-testid={`rate-${product.code}-${grade}`}
            className="flex items-center gap-3 rounded-lg border px-3 py-2.5"
          >
            <span
              aria-hidden
              className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground"
            >
              {grade}
            </span>
            <span className="flex flex-col">
              <span className="sr-only">{t("grade", { grade })}</span>
              <span className="font-medium tabular-nums">
                {product.rates[grade] ? (
                  t("rate", { rate: product.rates[grade] })
                ) : (
                  <span className="text-muted-foreground">{t("missing")}</span>
                )}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex justify-between text-xs text-muted-foreground" aria-hidden>
        <span>{t("lowRisk")}</span>
        <span>{t("highRisk")}</span>
      </div>
    </section>
  );
}
