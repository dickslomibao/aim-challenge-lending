"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { makeQueryClient } from "./client";

/** One QueryClient per browser session (ADR-002). */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState<QueryClient>(() => makeQueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
