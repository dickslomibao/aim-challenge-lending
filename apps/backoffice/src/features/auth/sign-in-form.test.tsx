// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import messages from "../../../messages/en.json";
import { renderWithProviders } from "../../test/render";
import { SignInForm } from "./sign-in-form";

const signIn = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("@/lib/session/actions", () => ({ signIn }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const a = messages.auth;

beforeEach(() => {
  signIn.mockReset();
  router.replace.mockReset();
});

function setup(mode: "demo" | "email" = "demo") {
  const user = userEvent.setup();
  renderWithProviders(<SignInForm mode={mode} />, { session: null });
  return user;
}

async function chooseAccount(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("combobox", { name: a.account }));
  await user.click(await screen.findByRole("option", { name: new RegExp(name) }));
}

describe("SignInForm", () => {
  it("has an account dropdown and a password field, no email field", () => {
    setup();
    expect(screen.getByRole("combobox", { name: a.account })).toBeInTheDocument();
    expect(screen.getByLabelText(a.password)).toHaveAttribute("type", "password");
    expect(screen.queryByRole("textbox", { name: /email/i })).not.toBeInTheDocument();
  });

  it("signs in the chosen account and goes to the dashboard", async () => {
    signIn.mockResolvedValue({ ok: true });
    const user = setup();
    await chooseAccount(user, "Leo Santiago");
    await user.type(screen.getByLabelText(a.password), "12345678");
    await user.click(screen.getByRole("button", { name: a.signIn }));
    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith("leo.santiago@whitebank.test", "12345678"),
    );
    expect(router.replace).toHaveBeenCalledWith("/");
  });

  it("shows an error for a wrong password and stays on the page", async () => {
    signIn.mockResolvedValue({ ok: false, code: "invalid_credentials" });
    const user = setup();
    await chooseAccount(user, "Rina Aquino");
    await user.type(screen.getByLabelText(a.password), "wrong");
    await user.click(screen.getByRole("button", { name: a.signIn }));
    expect(await screen.findByText(a.errors.invalid_credentials)).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("requires an account and a password before calling the server", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: a.signIn }));
    expect(await screen.findByText(a.errors.accountRequired)).toBeInTheDocument();
    expect(screen.getByText(a.errors.passwordRequired)).toBeInTheDocument();
    expect(signIn).not.toHaveBeenCalled();
  });

  describe("with demo mode off (DEMO_LOGIN=off)", () => {
    it("shows a work email field instead of the account dropdown", () => {
      setup("email");
      expect(screen.getByRole("textbox", { name: a.email })).toHaveAttribute("type", "email");
      expect(screen.queryByRole("combobox", { name: a.account })).not.toBeInTheDocument();
    });

    it("signs in with the typed email", async () => {
      signIn.mockResolvedValue({ ok: true });
      const user = setup("email");
      await user.type(screen.getByLabelText(a.email), "  rina.aquino@whitebank.test ");
      await user.type(screen.getByLabelText(a.password), "12345678");
      await user.click(screen.getByRole("button", { name: a.signIn }));
      await waitFor(() =>
        expect(signIn).toHaveBeenCalledWith("rina.aquino@whitebank.test", "12345678"),
      );
    });

    it("validates the email before calling the server", async () => {
      const user = setup("email");
      await user.type(screen.getByLabelText(a.email), "not-an-email");
      await user.type(screen.getByLabelText(a.password), "x");
      await user.click(screen.getByRole("button", { name: a.signIn }));
      expect(await screen.findByText(a.errors.emailInvalid)).toBeInTheDocument();
      expect(signIn).not.toHaveBeenCalled();
    });
  });
});
