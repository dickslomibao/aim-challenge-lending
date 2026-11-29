"use client";

import type { ComponentProps } from "react";
import { Input } from "@whitebank/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@whitebank/ui/components/input-group";
import { cn } from "@whitebank/ui/lib/utils";

import { usePesoSign } from "@/lib/money/format";
import { formatAmountInput, parseAmountInput } from "@/lib/money/money";

type AmountInputProps = Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & {
  /** A plain decimal string ("150000.50"), or null when empty (ADR-003 R5). */
  value: string | null;
  onChange: (value: string | null) => void;
};

/**
 * Peso amount field: the locale's peso sign (₱) as an add-on, digits and one decimal point only (letters never appear),
 * thousands separators while typing, and the value held as a decimal string.
 */
export function AmountInput({ value, onChange, className, ...props }: AmountInputProps) {
  const pesoSign = usePesoSign();
  return (
    <InputGroup>
      <InputGroupAddon>
        <InputGroupText>{pesoSign}</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={cn("tabular-nums", className)}
        value={formatAmountInput(value)}
        onChange={(event) => onChange(parseAmountInput(event.target.value))}
      />
    </InputGroup>
  );
}

/**
 * Whole-number field (months): anything but digits is dropped as it is typed. Works both
 * controlled and with react-hook-form's `register`, which reads the cleaned value.
 */
export function WholeNumberInput({
  onChange,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <Input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={cn("tabular-nums", className)}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "");
        if (digits !== event.target.value) event.target.value = digits;
        onChange?.(event);
      }}
    />
  );
}
