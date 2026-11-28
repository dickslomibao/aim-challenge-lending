// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import messages from "../../../../../../messages/en.json";
import { renderWithProviders } from "@/test/render";

import ProductNotFound from "./not-found";

describe("Product not-found page", () => {
  it("explains in the catalog's words that the product does not exist", () => {
    renderWithProviders(<ProductNotFound />);
    const m = messages.products.detail;
    expect(screen.getByText(m.notFound.title)).toBeInTheDocument();
    expect(screen.getByText(m.notFound.generic)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: m.back })).toHaveAttribute(
      "href",
      "/configuration/products",
    );
  });
});
