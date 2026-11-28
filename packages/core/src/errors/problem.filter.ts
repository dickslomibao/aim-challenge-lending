import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";

import { ProblemException, type ProblemDetails } from "./problem";

const typeFor = (code: string) => `https://whitebank.test/problems/${code}`;

/** Renders every error as RFC 9457 problem+json (ADR-003 R1). Never leaks internals. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toProblem(exception);
    res.status(body.status).type("application/problem+json").json(body);
  }

  private toProblem(exception: unknown): ProblemDetails {
    if (exception instanceof ProblemException) {
      const status = exception.getStatus();
      return {
        type: typeFor(exception.code),
        title: exception.title,
        status,
        detail: exception.detail,
        code: exception.code,
        ...(exception.errors?.length ? { errors: exception.errors } : {}),
      };
    }
    // Nest HTTP errors (unknown route, malformed JSON) and Express/body-parser client errors
    // (413 body too large, 415 charset) both carry a status. Never echo their message: it can
    // contain request text.
    const status =
      exception instanceof HttpException ? exception.getStatus() : clientErrorStatus(exception);
    if (status !== undefined) return httpProblem(status);

    // Unexpected: log the error (no request data or personal data), return a generic body.
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return httpProblem(HttpStatus.INTERNAL_SERVER_ERROR);
  }
}

type KnownStatus = { code: string; title: string; detail: string };

/** Fixed code, title and detail per status (RFC 9457: title does not vary per occurrence). */
const KNOWN: Record<number, KnownStatus> = {
  400: {
    code: "malformed_body",
    title: "Bad Request",
    detail: "The request body is not valid JSON.",
  },
  404: { code: "not_found", title: "Not Found", detail: "The requested resource was not found." },
  405: {
    code: "method_not_allowed",
    title: "Method Not Allowed",
    detail: "This method is not allowed here.",
  },
  413: {
    code: "payload_too_large",
    title: "Payload Too Large",
    detail: "The request body is too large.",
  },
  415: {
    code: "unsupported_media_type",
    title: "Unsupported Media Type",
    detail: "Send the request body as JSON (UTF-8).",
  },
  429: {
    code: "too_many_requests",
    title: "Too Many Requests",
    detail: "Too many attempts. Try again in a minute.",
  },
  500: {
    code: "internal",
    title: "Internal error",
    detail: "Something went wrong. Try again later.",
  },
};

function httpProblem(status: number): ProblemDetails {
  const known = KNOWN[status];
  if (known) return { type: typeFor(known.code), status, ...known };
  const code = `http_${status}`;
  return {
    type: typeFor(code),
    title: status >= 500 ? "Server error" : "Request error",
    status,
    detail: "The request could not be completed.",
    code,
  };
}

/** A 4xx status from a non-Nest error (e.g. body-parser's `status`/`statusCode`), else undefined. */
function clientErrorStatus(exception: unknown): number | undefined {
  if (typeof exception !== "object" || exception === null) return undefined;
  const { status, statusCode } = exception as { status?: unknown; statusCode?: unknown };
  const value = typeof status === "number" ? status : statusCode;
  return typeof value === "number" && value >= 400 && value < 500 ? value : undefined;
}
