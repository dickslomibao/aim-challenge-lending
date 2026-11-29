"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

import { useCan } from "@/lib/session/provider";

import { NewApplicationSheet } from "./new-application-sheet";

const OpenContext = createContext<(() => void) | null>(null);

/**
 * One New application sheet for the whole staff shell, so the sidebar shortcut and the
 * Applications button open it in place on any page. Only users with `application.create` get
 * it; for everyone else `useNewApplication()` is null and the entry points are hidden.
 */
export function NewApplicationProvider({ children }: { children: ReactNode }) {
  const canCreate = useCan("application.create");
  const [open, setOpen] = useState(false);
  const show = useCallback(() => setOpen(true), []);
  const value = useMemo(() => (canCreate ? show : null), [canCreate, show]);

  return (
    <OpenContext.Provider value={value}>
      {children}
      {canCreate ? <NewApplicationSheet open={open} onOpenChange={setOpen} /> : null}
    </OpenContext.Provider>
  );
}

/** Opens the New application sheet; null when the user cannot create applications. */
export const useNewApplication = () => useContext(OpenContext);
