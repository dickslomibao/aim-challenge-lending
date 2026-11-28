import { describe, expect, it } from "vitest";

import {
  compareAmounts,
  formatAmountInput,
  hasCentavos,
  isAmountInRange,
  parseAmountInput,
} from "./money";

describe("money helpers", () => {
  it("parses typed input into a plain decimal string", () => {
    expect(parseAmountInput("150,000")).toBe("150000");
    expect(parseAmountInput("₱1,000,000.509")).toBe("1000000.50");
    expect(parseAmountInput("12.")).toBe("12.");
    expect(parseAmountInput("")).toBeNull();
  });

  it("formats a decimal string for the input without losing cents", () => {
    expect(formatAmountInput("100000.50")).toBe("100,000.50");
    expect(formatAmountInput("1000000")).toBe("1,000,000");
    expect(formatAmountInput(null)).toBe("");
  });

  it("checks the range without turning the value into a stored float", () => {
    expect(isAmountInRange("1", 1, 10_000_000)).toBe(true);
    expect(isAmountInRange("10000000.00", 1, 10_000_000)).toBe(true);
    expect(isAmountInRange("10000000.01", 1, 10_000_000)).toBe(false);
    expect(isAmountInRange("0.99", 1, 10_000_000)).toBe(false);
    expect(isAmountInRange("abc", 1, 10_000_000)).toBe(false);
  });

  it("compares and detects centavos exactly", () => {
    expect(["1000000.00", "100000.50", "100000.49"].sort(compareAmounts)).toEqual([
      "100000.49",
      "100000.50",
      "1000000.00",
    ]);
    expect(hasCentavos("100000.50")).toBe(true);
    expect(hasCentavos("100000.00")).toBe(false);
  });
});
