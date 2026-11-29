// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeProductsApi } from "../test-api";
import { ProductsView } from "./products-view";
import { navigation } from "@/test/navigation";

vi.mock("next/navigation", () => import("@/test/navigation").then((m) => m.navigationModule));

const m = messages.products;

async function setup() {
  renderWithProviders(<ProductsView />, { session: sessions.leo });
  await screen.findByTestId("product-row-PL");
}

beforeEach(() => navigation.reset("/configuration/products"));
afterEach(() => vi.unstubAllGlobals());

describe("Products page (read-only)", () => {
  it("shows the header, the read-only note and the seeded product from the API", async () => {
    const { fetchMock } = installFakeProductsApi();
    await setup();
    expect(fetchMock).toHaveBeenCalledWith("/api/products", expect.anything());
    expect(screen.getByRole("heading", { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getByText(m.description)).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(m.readOnlyNote);
    expect(screen.getAllByTestId(/^product-row-/).map((r) => r.dataset.testid)).toEqual([
      "product-row-PL",
    ]);
  });

  it("takes the column names from the message catalog", async () => {
    installFakeProductsApi();
    await setup();
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(Object.values(m.columns));
  });

  it("offers a retry when products cannot be loaded", async () => {
    const { fetchMock } = installFakeProductsApi({ failing: true });
    renderWithProviders(<ProductsView />, { session: sessions.leo });
    expect(await screen.findByText(m.loadError.title)).toBeInTheDocument();
    const calls = fetchMock.mock.calls.length;
    await userEvent.setup().click(screen.getByRole("button", { name: m.loadError.retry }));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
  });

  it("offers no way to create or edit products", async () => {
    installFakeProductsApi();
    await setup();
    // Read-only: no create, add or edit action (the only buttons page the list).
    expect(screen.queryByRole("button", { name: /new|create|add|edit/i })).not.toBeInTheDocument();
    for (const button of screen.queryAllByRole("button"))
      expect(button.closest("[data-testid=pagination]")).not.toBeNull();
  });

  it("searches by code or name, with the pagination bar", async () => {
    installFakeProductsApi();
    await setup();
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("1–1 of 1");
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: messages.table.search }), "pl");
    await waitFor(() => expect(navigation.query()).toBe("q=pl"));
    expect(screen.getByTestId("product-row-PL")).toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox", { name: messages.table.search }));
    await user.type(screen.getByRole("searchbox", { name: messages.table.search }), "mortgage");
    expect(await screen.findByTestId("no-matches")).toBeInTheDocument();
  });

  it("shows the product's core product, ranges, channels and status", async () => {
    installFakeProductsApi();
    await setup();
    const pl = screen.getByTestId("product-row-PL");
    expect(pl).toHaveTextContent("Personal loan");
    expect(pl).toHaveTextContent(m.unsecured);
    expect(pl).toHaveTextContent("CORE-PL-01");
    expect(pl).toHaveTextContent("Personal loan core product");
    expect(pl).toHaveTextContent("₱20,000 – ₱500,000");
    expect(pl).toHaveTextContent("6–36 months");
    for (const c of Object.values(m.channels)) expect(pl).toHaveTextContent(c);
    expect(pl).toHaveTextContent("Published · v6");
  });

  it("says the core catalogue is unavailable when the core did not answer", async () => {
    installFakeProductsApi({ coreDown: true });
    await setup();
    const pl = screen.getByTestId("product-row-PL");
    expect(pl).toHaveTextContent("CORE-PL-01");
    expect(pl).toHaveTextContent(m.coreUnavailable);
  });

  it("links each product to its detail page and keeps rates off the list", async () => {
    installFakeProductsApi();
    await setup();
    expect(screen.getByRole("link", { name: "View Personal loan" })).toHaveAttribute(
      "href",
      "/configuration/products/PL",
    );
    expect(screen.queryByText(m.rates.title)).not.toBeInTheDocument();
  });

  it("opens the product when any part of its row is clicked", async () => {
    installFakeProductsApi();
    await setup();
    await userEvent.setup().click(screen.getByText("6–36 months"));
    expect(navigation.push).toHaveBeenCalledWith("/configuration/products/PL");
  });

  it("shows no access and loads nothing without products.view", async () => {
    const { fetchMock } = installFakeProductsApi();
    renderWithProviders(<ProductsView />, { session: sessions.viewer });
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(screen.queryByTestId("product-row-PL")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
