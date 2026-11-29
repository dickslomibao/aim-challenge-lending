// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "../../../../messages/en.json";
import { renderWithProviders, sessions } from "../../../test/render";
import { installFakeProductsApi } from "../test-api";
import { ProductDetailView } from "./product-detail-view";
import { ProductRates } from "./product-rates";

const m = messages.products;

afterEach(() => vi.unstubAllGlobals());

describe("Product detail (read-only)", () => {
  it("shows the personal loan's terms from the API", async () => {
    const { fetchMock } = installFakeProductsApi();
    renderWithProviders(<ProductDetailView code="PL" />, { session: sessions.leo });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Personal loan" }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/products/PL", expect.anything());
    expect(screen.getByText("Published · v6")).toBeInTheDocument();
    const terms = screen.getByTestId("product-terms");
    expect(terms).toHaveTextContent("CORE-PL-01");
    expect(terms).toHaveTextContent("Personal loan core product");
    expect(terms).toHaveTextContent(m.unsecured);
    expect(terms).toHaveTextContent("₱20,000 – ₱500,000");
    expect(terms).toHaveTextContent("6–36 months");
    expect(screen.getByTestId("auto-approve-limit")).toHaveTextContent("₱300,000");
    for (const c of Object.values(m.channels)) expect(terms).toHaveTextContent(c);
    expect(screen.getByRole("link", { name: m.detail.back })).toHaveAttribute(
      "href",
      "/configuration/products",
    );
  });

  it("shows the monthly rate for each risk grade, lowest risk first", async () => {
    installFakeProductsApi();
    renderWithProviders(<ProductDetailView code="PL" />, { session: sessions.leo });
    const rates = await screen.findByTestId("rates-PL");
    expect(rates).toHaveTextContent(m.rates.title);
    expect(rates).toHaveTextContent(m.rates.description.replace("{product}", "Personal loan"));
    const expected = { A: "1.20", B: "1.40", C: "1.60", D: "1.80", E: "2.00" };
    for (const [grade, rate] of Object.entries(expected))
      expect(screen.getByTestId(`rate-PL-${grade}`)).toHaveTextContent(`${rate}% / month`);
    expect(screen.getAllByTestId(/^rate-PL-/).map((r) => r.dataset.testid)).toEqual([
      "rate-PL-A",
      "rate-PL-B",
      "rate-PL-C",
      "rate-PL-D",
      "rate-PL-E",
    ]);
  });

  it("explains a core catalogue outage and still shows the terms", async () => {
    installFakeProductsApi({ coreDown: true });
    renderWithProviders(<ProductDetailView code="PL" />, { session: sessions.leo });
    expect(await screen.findByText(m.coreUnavailableNote)).toBeInTheDocument();
    const terms = screen.getByTestId("product-terms");
    expect(terms).toHaveTextContent("CORE-PL-01");
    expect(terms).toHaveTextContent(m.coreUnavailable);
    expect(terms).toHaveTextContent("₱20,000 – ₱500,000");
  });

  it("tells a core that does not know the code apart from an outage", async () => {
    installFakeProductsApi({ coreUnknown: true });
    renderWithProviders(<ProductDetailView code="PL" />, { session: sessions.leo });
    const terms = await screen.findByTestId("product-terms");
    expect(terms).toHaveTextContent(m.coreUnknown);
    expect(terms).not.toHaveTextContent(m.coreUnavailable);
    expect(screen.queryByText(m.coreUnavailableNote)).not.toBeInTheDocument();
    expect(terms).toHaveTextContent("v6");
  });

  it("shows a placeholder for a grade without a rate", async () => {
    const { mockProductDtos } = await import("../mock-data");
    const { toLoanProduct } = await import("../api");
    const { A, B, C, D } = mockProductDtos[0]!.rates;
    renderWithProviders(
      <ProductRates product={toLoanProduct({ ...mockProductDtos[0]!, rates: { A, B, C, D } })} />,
    );
    expect(screen.getByTestId("rate-PL-E")).toHaveTextContent(m.rates.missing);
    expect(screen.getByTestId("rate-PL-D")).toHaveTextContent("1.80% / month");
  });

  it("says when a product code does not exist (API 404)", async () => {
    installFakeProductsApi();
    renderWithProviders(<ProductDetailView code="XX" />, { session: sessions.leo });
    expect(await screen.findByText(m.detail.notFound.title)).toBeInTheDocument();
    expect(screen.getByText("There is no product with code XX.")).toBeInTheDocument();
  });

  it("shows no access without products.view", () => {
    const { fetchMock } = installFakeProductsApi();
    renderWithProviders(<ProductDetailView code="PL" />, { session: sessions.viewer });
    expect(screen.getByText(m.noAccess.title)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
