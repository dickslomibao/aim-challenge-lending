"use client";

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@whitebank/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";

import { PAGE_SIZES } from "@/lib/table/use-paged";

/**
 * The pagination bar under a work list, after the shadcn data table (spec "Pagination bar"): the
 * rows shown and the total, rows per page, the page, and first / previous / next / last. Serves
 * client-side and server-side paging alike.
 */
export function DataTablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const t = useTranslations("table");
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const nav = [
    { key: "first", icon: ChevronsLeftIcon, to: 1, off: page <= 1, wide: true },
    { key: "previous", icon: ChevronLeftIcon, to: page - 1, off: page <= 1, wide: false },
    { key: "next", icon: ChevronRightIcon, to: page + 1, off: page >= pages, wide: false },
    { key: "last", icon: ChevronsRightIcon, to: pages, off: page >= pages, wide: true },
  ] as const;
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-3 text-sm"
      data-testid="pagination"
    >
      <p className="text-muted-foreground tabular-nums" data-testid="pagination-range">
        {t("range", { from, to, total })}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="font-medium">{t("rowsPerPage")}</span>
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <SelectTrigger size="sm" className="w-20" aria-label={t("rowsPerPage")}>
              <SelectValue>{pageSize}</SelectValue>
            </SelectTrigger>
            <SelectContent side="top">
              {PAGE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <span className="font-medium tabular-nums" data-testid="pagination-page">
          {t("page", { page, pages })}
        </span>
        <div className="flex items-center gap-2">
          {nav.map(({ key, icon: Icon, to, off, wide }) => (
            <Button
              key={key}
              variant="outline"
              size="icon"
              className={wide ? "hidden size-8 sm:inline-flex" : "size-8"}
              disabled={off}
              onClick={() => onPageChange(to)}
              aria-label={t(key)}
            >
              <Icon />
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
