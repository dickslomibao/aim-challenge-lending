import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";

import { readJson } from "./errors";
import { SESSION_COOKIE } from "./identity";

/** Base URL of the NestJS API, server side only. */
export const API_URL = process.env.API_URL ?? "http://localhost:3000";

/** The caller's session token, if signed in. */
export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** `Authorization` header for the caller (empty when not signed in). */
export async function authHeader(): Promise<Record<string, string>> {
  const token = await sessionToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Calls the API from the server as the signed-in user. Throws ApiError on failure. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  // Personal, uncached data: render at request time, so code after it (e.g. TanStack's
  // Date.now() when prefetching) is never treated as prerendering (cacheComponents).
  await connection();
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers,
      ...(await authHeader()),
    },
  });
  return readJson<T>(res);
}
