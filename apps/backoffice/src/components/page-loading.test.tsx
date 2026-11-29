// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import messages from "../../messages/en.json";
import { PageLoading } from "./page-loading";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: "loading") => messages.shell[key],
}));

describe("Page loading placeholder", () => {
  it("announces that the page is loading", async () => {
    render(await PageLoading());
    expect(screen.getByRole("status", { name: messages.shell.loading })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});
