// @vitest-environment jsdom
import { useState } from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderWithProviders } from "../test/render";
import { AmountInput, WholeNumberInput } from "./number-inputs";

function Amount({ onValue }: { onValue: (v: string | null) => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <AmountInput
      aria-label="Amount"
      value={value}
      onChange={(v) => {
        setValue(v);
        onValue(v);
      }}
    />
  );
}

describe("AmountInput", () => {
  it("shows the peso sign, drops letters and keeps a decimal string", async () => {
    let last: string | null = null;
    renderWithProviders(<Amount onValue={(v) => (last = v)} />);
    expect(screen.getByText("₱")).toBeInTheDocument();
    const input = screen.getByLabelText("Amount");
    await userEvent.type(input, "12a0b000.5x0");
    expect(input).toHaveValue("120,000.50");
    expect(last).toBe("120000.50");
    expect(input).toHaveAttribute("inputmode", "decimal");
  });
});

describe("WholeNumberInput", () => {
  it("accepts digits only", async () => {
    function Tenor() {
      const [value, setValue] = useState("");
      return (
        <WholeNumberInput
          aria-label="Tenor"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      );
    }
    renderWithProviders(<Tenor />);
    const input = screen.getByLabelText("Tenor");
    await userEvent.type(input, "3x6.m");
    expect(input).toHaveValue("36");
    expect(input).toHaveAttribute("inputmode", "numeric");
  });
});
