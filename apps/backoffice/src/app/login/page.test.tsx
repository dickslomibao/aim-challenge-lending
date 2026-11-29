// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import { renderWithProviders } from "../../test/render";

vi.mock("@/lib/session/server", () => ({ getSession: async () => null }));
vi.mock("@/lib/session/actions", () => ({ isDemoLoginEnabled: async () => true }));
vi.mock("@/features/auth/sign-in-form", () => ({
  SignInForm: () => <form aria-label="sign-in" />,
}));
vi.mock("next-intl/server", () => ({
  // Resolves dotted keys ("brand.headline") against en.json; ignores ICU arguments. `rich` drops
  // the tags and keeps their text, which is enough to check the words shown.
  getTranslations: async (ns: "auth" | "app") => {
    const lookup = (key: string) =>
      key
        .split(".")
        .reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], messages[ns]) as string;
    return Object.assign(lookup, {
      rich: (key: string) => lookup(key).replace(/<\/?[a-z]+>/g, ""),
    });
  },
}));

const { default: LoginPage } = await import("./page");

describe("Sign-in page (spec backoffice-theme)", () => {
  it("Sign-in page: shows the theme menu beside the form", async () => {
    renderWithProviders(await LoginPage());
    expect(screen.getByRole("button", { name: messages.theme.label })).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "sign-in" })).toBeInTheDocument();
  });

  it("Sign-in brand surface: follows the theme (slate in light, ink in dark), with the mark and name", async () => {
    renderWithProviders(await LoginPage());
    const panel = screen.getByRole("region", { name: messages.app.product });
    expect(panel.closest("main")).toHaveClass("bg-muted", "dark:bg-background");
    expect(panel).toHaveTextContent(messages.app.name);
    // Phones and tablets: the brand header above the form (the panel is desktop only).
    expect(screen.getByTestId("brand-header")).toHaveTextContent(messages.app.name);
  });
});
