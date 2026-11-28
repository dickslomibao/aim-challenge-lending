/** RFC 9457 problem details from the API (ADR-003 R1). */
export type ProblemFieldError = { field: string; code: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly errors: ProblemFieldError[] = [],
  ) {
    super(`API ${status} ${code}`);
    this.name = "ApiError";
  }
}

export const isApiError = (value: unknown): value is ApiError => value instanceof ApiError;

/** Turns a non-OK response into an ApiError, tolerating bodies that are not problem+json. */
export async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { code?: string; errors?: ProblemFieldError[] };
    return new ApiError(res.status, body.code ?? `http_${res.status}`, body.errors ?? []);
  } catch {
    return new ApiError(res.status, `http_${res.status}`);
  }
}

export async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}
