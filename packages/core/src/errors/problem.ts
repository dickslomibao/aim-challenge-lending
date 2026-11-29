import { HttpException, HttpStatus } from "@nestjs/common";

export type ProblemFieldError = { field: string; code: string };

/** RFC 9457 problem details body (ADR-003 R1). `detail` is always present. */
export type ProblemDetails = {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  errors?: ProblemFieldError[];
};

/** Throw this for any expected failure; the filter renders it as problem+json. */
export class ProblemException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    readonly title: string,
    readonly detail: string,
    readonly errors?: ProblemFieldError[],
  ) {
    super({ code, title, detail, errors }, status);
  }
}

export const problems = {
  unauthenticated: (detail = "Sign in to continue.") =>
    new ProblemException(HttpStatus.UNAUTHORIZED, "unauthenticated", "Unauthenticated", detail),
  invalidCredentials: () =>
    new ProblemException(
      HttpStatus.UNAUTHORIZED,
      "invalid_credentials",
      "Invalid credentials",
      "The email or password is incorrect.",
    ),
  userInactive: () =>
    new ProblemException(
      HttpStatus.UNAUTHORIZED,
      "user_inactive",
      "User inactive",
      "This user is inactive.",
    ),
  forbidden: (permission?: string) =>
    new ProblemException(
      HttpStatus.FORBIDDEN,
      "forbidden",
      "Forbidden",
      permission ? `Requires permission ${permission}.` : "You do not have permission to do this.",
    ),
  notFound: (what: string) =>
    new ProblemException(HttpStatus.NOT_FOUND, "not_found", "Not Found", `${what} was not found.`),
  conflict: (code: string, detail: string) =>
    new ProblemException(HttpStatus.CONFLICT, code, "Conflict", detail),
  /** An external service needed for this action is down or did not answer in time. */
  unavailable: (code: string, detail: string) =>
    new ProblemException(HttpStatus.SERVICE_UNAVAILABLE, code, "Service unavailable", detail),
  validation: (errors: ProblemFieldError[]) =>
    new ProblemException(
      HttpStatus.BAD_REQUEST,
      "validation",
      "Validation failed",
      "One or more fields are invalid.",
      errors,
    ),
};
