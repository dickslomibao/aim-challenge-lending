// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { renderWithProviders } from "../test/render";
import { DatePicker, formatDay, parseDay } from "./date-picker";

function Picker({ initial = "", min, max }: { initial?: string; min?: string; max?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <DatePicker
        label="From"
        placeholder="From date"
        value={value}
        min={min}
        max={max}
        onChange={setValue}
      />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe("DatePicker", () => {
  it("reads and writes plain YYYY-MM-DD days without a time zone shift", () => {
    expect(formatDay(parseDay("2026-11-29")!)).toBe("2026-11-29");
    expect(parseDay("29/11/2026")).toBeNull();
  });

  it("opens a calendar, picks a day, shows it, and clears it", async () => {
    renderWithProviders(<Picker initial="2026-11-15" />);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "From" });
    expect(trigger).toHaveTextContent("Nov 15, 2026");
    await user.click(trigger);
    const grid = await screen.findByRole("grid");
    await user.click(within(grid).getByRole("button", { name: /November 20/ }));
    expect(screen.getByTestId("value")).toHaveTextContent("2026-11-20");
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear From" }));
    expect(screen.getByTestId("value")).toBeEmptyDOMElement();
    expect(screen.getByRole("button", { name: "From" })).toHaveTextContent("From date");
  });

  it("disables days outside min and max", async () => {
    renderWithProviders(<Picker initial="2026-11-15" min="2026-11-10" max="2026-11-20" />);
    await userEvent.setup().click(screen.getByRole("button", { name: "From" }));
    const grid = await screen.findByRole("grid");
    expect(within(grid).getByRole("button", { name: /November 9/ })).toBeDisabled();
    expect(within(grid).getByRole("button", { name: /November 21/ })).toBeDisabled();
    expect(within(grid).getByRole("button", { name: /November 15/ })).toBeEnabled();
  });
});
