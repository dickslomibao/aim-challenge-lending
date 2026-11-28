import "server-only";

import { apiFetch } from "@/lib/api/server";
import { isApiError } from "@/lib/api/errors";

import type { Session } from "./types";

/** Loads the caller from the API. Null when the demo user is unknown or inactive (401). */
export async function getSession(): Promise<Session | null> {
  try {
    return await apiFetch<Session>("/me");
  } catch (error) {
    if (isApiError(error) && error.status === 401) return null;
    throw error;
  }
}

export const can = (session: Session | null, permission: string) =>
  !!session?.permissions.includes(permission);
