"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { Session } from "./types";

const SessionContext = createContext<Session | null>(null);

/** Loaded on the server in the shell layout (ADR-002 R4). */
export function SessionProvider({
  session,
  children,
}: {
  session: Session | null;
  children: ReactNode;
}) {
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

/** UI hint only (rule E7): the API still checks every call. */
export function useCan(permission: string) {
  return !!useSession()?.permissions.includes(permission);
}
