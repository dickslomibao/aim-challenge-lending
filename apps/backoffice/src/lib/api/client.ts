import { readJson } from "./errors";

/**
 * Browser-side calls go to the same-origin proxy `/api/*` (ADR-002 R2), which adds the
 * identity on the server. Throws ApiError on failure.
 */
export async function apiClient<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
  });
  return readJson<T>(res);
}

export const jsonBody = (value: unknown): RequestInit["body"] => JSON.stringify(value);
