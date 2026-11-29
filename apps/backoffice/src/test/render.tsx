import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";

import { SessionProvider } from "@/lib/session/provider";
import type { Session } from "@/lib/session/types";
import { TooltipProvider } from "@whitebank/ui/components/tooltip";
import messages from "../../messages/en.json";

export const sessions = {
  leo: {
    id: "u-leo",
    name: "Leo Santiago",
    email: "leo.santiago@whitebank.test",
    roleKey: "tenantAdmin",
    authorityLimit: null,
    permissions: [
      "users.view",
      "users.manage",
      "roles.view",
      "roles.manage",
      "permissions.view",
      "products.view",
      "decisioning.view",
      "simulators.manage",
      "reports.view",
      "audit.view",
    ],
  },
  viewer: {
    id: "u-viewer",
    name: "Read Only",
    email: "viewer@whitebank.test",
    roleKey: "approver",
    authorityLimit: null,
    permissions: ["users.view", "roles.view"],
  },
  paolo: {
    id: "u-paolo",
    name: "Paolo Tan",
    email: "paolo.tan@whitebank.test",
    roleKey: "loanOfficer",
    authorityLimit: null,
    permissions: [
      "application.create",
      "application.view",
      "referral.review",
      "terms.recommend",
      "products.view",
    ],
  },
  marco: {
    id: "u-marco",
    name: "Marco Bautista",
    email: "marco.bautista@whitebank.test",
    roleKey: "opsMaker",
    authorityLimit: null,
    permissions: ["application.view", "booking.create"],
  },
  lara: {
    id: "u-lara",
    name: "Lara Gomez",
    email: "lara.gomez@whitebank.test",
    roleKey: "opsChecker",
    authorityLimit: null,
    permissions: ["application.view", "booking.check"],
  },
  diane: {
    id: "u-diane",
    name: "Diane Yu",
    email: "diane.yu@whitebank.test",
    roleKey: "complianceAuditor",
    authorityLimit: null,
    permissions: [
      "audit.view",
      "application.view",
      "users.view",
      "roles.view",
      "permissions.view",
      "products.view",
      "decisioning.view",
      "reports.view",
    ],
  },
  ben: {
    id: "u-ben",
    name: "Ben Ocampo",
    email: "ben.ocampo@whitebank.test",
    roleKey: "approver",
    authorityLimit: "100000.00",
    permissions: ["application.view", "referral.review", "application.approve", "reports.view"],
  },
  rina: {
    id: "u-rina",
    name: "Rina Aquino",
    email: "rina.aquino@whitebank.test",
    roleKey: "approver",
    authorityLimit: "1000000.00",
    permissions: ["application.view", "referral.review", "application.approve", "reports.view"],
  },
} satisfies Record<string, Session>;

type Options = RenderOptions & { session?: Session | null };

/** Renders with the app's providers: messages, a fresh query cache, the session, tooltips. */
export function renderWithProviders(
  ui: ReactElement,
  { session = sessions.leo, ...options }: Options = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Providers({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="en" messages={messages} timeZone="Asia/Manila">
        <QueryClientProvider client={queryClient}>
          <SessionProvider session={session}>
            <TooltipProvider>{children}</TooltipProvider>
          </SessionProvider>
        </QueryClientProvider>
      </NextIntlClientProvider>
    );
  }
  return { queryClient, ...render(ui, { wrapper: Providers, ...options }) };
}
