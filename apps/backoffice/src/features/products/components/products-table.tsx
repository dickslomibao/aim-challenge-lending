"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Badge } from "@whitebank/ui/components/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@whitebank/ui/components/table";

import { DataTablePagination } from "@/components/data-table-pagination";
import { NoMatchesRow, TableToolbar } from "@/components/table-toolbar";
import { usePeso } from "@/lib/money/format";
import { useListParams } from "@/lib/table/use-list-params";
import { matchesSearch, pageOf } from "@/lib/table/use-paged";

import type { LoanProduct } from "../types";

/** The bank's products with their core product, ranges, channels and status. */
export function ProductsTable({ products }: { products: LoanProduct[] }) {
  const t = useTranslations("products");
  const peso = usePeso();
  const router = useRouter();
  // Search and page live in the URL; one product today, so the rows page in the browser.
  const params = useListParams([] as const);
  const { view } = params;
  const filtered = products.filter((p) => matchesSearch(view.q, p.code, p.name));
  const paged = pageOf(filtered, view.page, view.pageSize);

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <TableToolbar
        search={params.search}
        onSearchChange={params.setSearch}
        placeholder={t("searchPlaceholder")}
        active={params.active}
        onClear={params.clear}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">{t("columns.product")}</TableHead>
            <TableHead>{t("columns.core")}</TableHead>
            <TableHead className="text-right">{t("columns.amount")}</TableHead>
            <TableHead className="text-right">{t("columns.tenor")}</TableHead>
            <TableHead>{t("columns.channels")}</TableHead>
            <TableHead className="pr-5">{t("columns.status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {paged.rows.length === 0 ? <NoMatchesRow colSpan={6} onClear={params.clear} /> : null}
          {paged.rows.map((p) => (
            <TableRow
              key={p.code}
              data-testid={`product-row-${p.code}`}
              // The whole row opens the product; the name stays a real link for keyboards.
              onClick={() => router.push(`/configuration/products/${p.code}`)}
              className="cursor-pointer"
            >
              <TableCell className="pl-5">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="flex h-8 min-w-10 items-center justify-center rounded-md bg-muted px-2 text-xs font-semibold"
                  >
                    {p.code}
                  </span>
                  <div className="space-y-0.5">
                    <Link
                      href={`/configuration/products/${p.code}`}
                      aria-label={t("viewLabel", { name: p.name })}
                      onClick={(event) => event.stopPropagation()}
                      className="font-medium underline-offset-4 focus-visible:underline"
                    >
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {p.secured ? t("secured") : t("unsecured")}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <p className="font-mono text-xs">{p.coreProduct.code}</p>
                <p
                  className={
                    p.coreProduct.name ? "text-xs text-muted-foreground" : "text-xs text-warning"
                  }
                >
                  {p.coreProduct.name ??
                    (p.coreAvailable ? t("coreUnknown") : t("coreUnavailable"))}
                </p>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {t("amountRange", { min: peso(p.minAmount), max: peso(p.maxAmount) })}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {t("tenorRange", { min: p.minTenorMonths, max: p.maxTenorMonths })}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {p.channels.map((c) => (
                    <Badge key={c} variant="outline">
                      {t(`channels.${c}`)}
                    </Badge>
                  ))}
                </div>
              </TableCell>
              <TableCell className="pr-5">
                <Badge variant="secondary" className="bg-success-soft text-success">
                  {t(`status.${p.status}`, { version: p.version })}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <DataTablePagination
        page={paged.page}
        pageSize={view.pageSize}
        total={paged.total}
        onPageChange={params.setPage}
        onPageSizeChange={params.setPageSize}
      />
    </div>
  );
}
