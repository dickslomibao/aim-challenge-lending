// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ThemeProvider } from "@/lib/theme/provider";
import messages from "../../messages/en.json";
import { renderWithProviders } from "../test/render";
import { ThemeToggle } from "./theme-toggle";

const m = messages.theme;

beforeEach(() => {
  // jsdom has no matchMedia; next-themes asks it for the system preference (light here).
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
  localStorage.clear();
  document.documentElement.className = "";
});
afterEach(() => vi.unstubAllGlobals());

const open = async () => {
  renderWithProviders(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: m.label }));
  return user;
};

describe("Theme switch", () => {
  it("follows the system by default and offers Light, Dark and System", async () => {
    await open();
    expect(screen.getByRole("menuitemradio", { name: m.system })).toBeChecked();
    expect(screen.getByRole("menuitemradio", { name: m.light })).toBeInTheDocument();
    expect(screen.getByRole("menuitemradio", { name: m.dark })).toBeInTheDocument();
    // The system is light here (matchMedia stub), so the page shows the light theme.
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("switches to dark and remembers it", async () => {
    const user = await open();
    await user.click(screen.getByRole("menuitemradio", { name: m.dark }));
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    expect(localStorage.getItem("theme")).toBe("dark");
  });

  it("switches back to light", async () => {
    localStorage.setItem("theme", "dark");
    const user = await open();
    await user.click(screen.getByRole("menuitemradio", { name: m.light }));
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
    expect(localStorage.getItem("theme")).toBe("light");
  });
});
