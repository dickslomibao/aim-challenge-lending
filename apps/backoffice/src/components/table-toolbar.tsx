"use client";

import { SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Button } from "@whitebank/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@whitebank/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@whitebank/ui/components/select";
import { TableCell, TableRow } from "@whitebank/ui/components/table";
import { cn } from "@whitebank/ui/lib/utils";

import { DatePicker } from "@/components/date-picker";
import { ALL } from "@/lib/table/list-view";

export { ALL };

/**
 * Search and filters above a work list (spec "Search and filters"), with Clear filters when any is
 * set. Each list passes its own filters (`FilterSelect`).
 */
export function TableToolbar({
  search,
  onSearchChange,
  placeholder,
  active,
  onClear,
  children,
}: {
  search: string;
  onSearchChange: (search: string) => void;
  placeholder: string;
  /** Whether a search or filter is set (shows Clear filters). */
  active: boolean;
  onClear: () => void;
  children?: ReactNode;
}) {
  const t = useTranslations("table");
  return (
    // One row on wide screens: the search takes the free width, filters keep theirs.
    <div
      className="flex flex-wrap items-center gap-2 border-b px-5 py-3 lg:flex-nowrap"
      data-testid="table-toolbar"
    >
      <InputGroup className="w-full sm:w-auto sm:min-w-56 sm:flex-1">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          aria-label={t("search")}
        />
      </InputGroup>
      {children}
      {active ? (
        <Button variant="ghost" size="sm" className="shrink-0" onClick={onClear}>
          <XIcon aria-hidden />
          {t("clear")}
        </Button>
      ) : null}
    </div>
  );
}

/** One filter as a shadcn Select with an "All" option. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** `dot`: a text colour class for a dot before the label (e.g. a status's colour). */
  options: { value: string; label: string; dot?: string }[];
}) {
  const t = useTranslations("table");
  const shown = options.find((o) => o.value === value)?.label ?? t("allOf", { label });
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full shrink-0 sm:w-44" aria-label={label}>
        {/* Explicit label so the server render is not blank before hydration. */}
        <SelectValue>{shown}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{t("allOf", { label })}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.dot ? (
              <span className={cn("size-2 shrink-0 rounded-full bg-current", o.dot)} aria-hidden />
            ) : null}
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** From and To dates (shadcn calendar pickers) for a submitted-date filter. */
export function DateRangeFilter({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}) {
  const t = useTranslations("table");
  return (
    <>
      <DatePicker
        className="w-full shrink-0 sm:w-40"
        label={t("from")}
        placeholder={t("fromPlaceholder")}
        value={from}
        max={to || undefined}
        onChange={(day) => onChange({ from: day, to })}
      />
      <DatePicker
        className="w-full shrink-0 sm:w-40"
        label={t("to")}
        placeholder={t("toPlaceholder")}
        value={to}
        min={from || undefined}
        onChange={(day) => onChange({ from, to: day })}
      />
    </>
  );
}

/** The row shown when a list has no rows at all (its own message), inside the table. */
export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <TableRow>
      <TableCell
        colSpan={colSpan}
        className="py-14 text-center text-sm text-muted-foreground"
        data-testid="empty-list"
      >
        {children}
      </TableCell>
    </TableRow>
  );
}

/** The row shown when the search and filters match nothing (spec "Back to page 1 and no matches"). */
export function NoMatchesRow({ colSpan, onClear }: { colSpan: number; onClear: () => void }) {
  const t = useTranslations("table");
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="py-10 text-center" data-testid="no-matches">
        <p className="text-sm text-muted-foreground">{t("noMatches")}</p>
        <Button variant="link" size="sm" onClick={onClear}>
          {t("clear")}
        </Button>
      </TableCell>
    </TableRow>
  );
}
