"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { CalendarIcon, XIcon } from "lucide-react";

import { Button } from "@whitebank/ui/components/button";
import { Calendar } from "@whitebank/ui/components/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@whitebank/ui/components/popover";
import { cn } from "@whitebank/ui/lib/utils";

/**
 * "2026-11-29" → a local Date at noon (so showing it in a zone a few hours away keeps the same
 * day); null when empty or malformed.
 */
export function parseDay(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null;
}

/** A local Date → "2026-11-29" (no time zone shift). */
export function formatDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

type DatePickerProps = {
  /** "YYYY-MM-DD", or "" for no date. */
  value: string;
  onChange: (value: string) => void;
  /** Accessible name of the trigger, e.g. "From". */
  label: string;
  placeholder: string;
  /** Earliest and latest selectable days, as "YYYY-MM-DD". */
  min?: string;
  max?: string;
  className?: string;
};

/**
 * shadcn date picker (Popover + Calendar): a button showing the chosen day, opening a calendar;
 * the value stays a plain "YYYY-MM-DD" string, and an × clears it.
 */
export function DatePicker({
  value,
  onChange,
  label,
  placeholder,
  min,
  max,
  className,
}: DatePickerProps) {
  const t = useTranslations("common.datePicker");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const selected = parseDay(value);
  const before = min ? parseDay(min) : null;
  const after = max ? parseDay(max) : null;

  return (
    <div className={cn("relative", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            aria-label={label}
            className={cn(
              "w-full justify-start gap-2 pr-8 font-normal",
              !selected && "text-muted-foreground",
            )}
          >
            <CalendarIcon aria-hidden />
            {selected ? format.dateTime(selected, { dateStyle: "medium" }) : placeholder}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selected ?? undefined}
            defaultMonth={selected ?? after ?? undefined}
            disabled={[...(before ? [{ before }] : []), ...(after ? [{ after }] : [])]}
            onSelect={(day) => {
              onChange(day ? formatDay(day) : "");
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {selected ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
          aria-label={t("clear", { label })}
          onClick={() => onChange("")}
        >
          <XIcon aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
