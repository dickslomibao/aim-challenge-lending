// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import messages from "../../messages/en.json";
import { renderWithProviders } from "../test/render";
import { DataTablePagination } from "./data-table-pagination";

const m = messages.table;
const bar = (page: number, total = 68, pageSize = 10) => {
  const onPageChange = vi.fn();
  const onPageSizeChange = vi.fn();
  renderWithProviders(
    <DataTablePagination
      page={page}
      pageSize={pageSize}
      total={total}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />,
  );
  return { onPageChange, onPageSizeChange };
};

describe("Pagination bar", () => {
  it("shows the range, the page and disables first and previous on page 1", () => {
    bar(1);
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("1–10 of 68");
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 7");
    expect(screen.getByRole("button", { name: m.first })).toBeDisabled();
    expect(screen.getByRole("button", { name: m.previous })).toBeDisabled();
    expect(screen.getByRole("button", { name: m.next })).toBeEnabled();
  });

  it("disables next and last on the last page", () => {
    bar(7);
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("61–68 of 68");
    expect(screen.getByRole("button", { name: m.next })).toBeDisabled();
    expect(screen.getByRole("button", { name: m.last })).toBeDisabled();
  });

  it("asks for the next, last and first pages", async () => {
    const { onPageChange } = bar(3);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: m.next }));
    await user.click(screen.getByRole("button", { name: m.last }));
    await user.click(screen.getByRole("button", { name: m.first }));
    expect(onPageChange.mock.calls).toEqual([[4], [7], [1]]);
  });

  it("changes the rows per page", async () => {
    const { onPageSizeChange } = bar(1);
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: m.rowsPerPage }));
    await user.click(await screen.findByRole("option", { name: "50" }));
    expect(onPageSizeChange).toHaveBeenCalledWith(50);
  });

  it("shows 0–0 of 0 and one page when empty", () => {
    bar(1, 0);
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("0–0 of 0");
    expect(screen.getByTestId("pagination-page")).toHaveTextContent("Page 1 of 1");
  });
});
