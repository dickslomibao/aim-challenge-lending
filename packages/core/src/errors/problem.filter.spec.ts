import { describe, expect, it, jest } from "@jest/globals";
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { ArgumentsHost } from "@nestjs/common";

import { problems } from "./problem";
import { ProblemDetailsFilter } from "./problem.filter";

/** Runs the filter and returns the status and JSON body it sent. */
function render(exception: unknown) {
  const sent: { status?: number; type?: string; body?: Record<string, unknown> } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    type(value: string) {
      sent.type = value;
      return this;
    },
    json(body: Record<string, unknown>) {
      sent.body = body;
      return this;
    },
  };
  const host = { switchToHttp: () => ({ getResponse: () => res }) } as unknown as ArgumentsHost;
  new ProblemDetailsFilter().catch(exception, host);
  return sent;
}

describe("ProblemDetailsFilter", () => {
  it.each([
    ["validation", problems.validation([{ field: "email", code: "email_invalid" }]), 400],
    ["forbidden", problems.forbidden(), 403],
    ["not found route", new NotFoundException(), 404],
    ["rate limit", new HttpException("Too Many Requests", HttpStatus.TOO_MANY_REQUESTS), 429],
    ["unexpected error", new Error("boom"), 500],
  ])("always sends problem+json with a detail (%s)", (_name, exception, status) => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const { status: sentStatus, type, body } = render(exception);
    expect(sentStatus).toBe(status);
    expect(type).toBe("application/problem+json");
    expect(typeof body?.detail).toBe("string");
    expect((body?.detail as string).length).toBeGreaterThan(0);
    expect(body).toEqual(expect.objectContaining({ status, code: expect.any(String) }));
  });

  it("never leaks the message of an unexpected error", () => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const { body } = render(new Error("database password is hunter2"));
    expect(JSON.stringify(body)).not.toContain("hunter2");
  });

  it("maps body-parser client errors to their status instead of 500, without logging", () => {
    const log = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    log.mockClear();
    const tooLarge = Object.assign(new Error("request entity too large"), {
      status: 413,
      statusCode: 413,
      type: "entity.too.large",
    });
    const { status, body } = render(tooLarge);
    expect(status).toBe(413);
    expect(body).toEqual(
      expect.objectContaining({ code: "payload_too_large", title: "Payload Too Large" }),
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("uses a fixed title and never echoes request or parser text", () => {
    const route = render(new NotFoundException("Cannot GET /secret-path"));
    expect(route.body?.title).toBe("Not Found");
    expect(JSON.stringify(route.body)).not.toContain("secret-path");

    const json = render(
      new BadRequestException("Expected ',' or '}' after property value in JSON at position 35"),
    );
    expect(json.body).toEqual(
      expect.objectContaining({ code: "malformed_body", title: "Bad Request" }),
    );
    expect(JSON.stringify(json.body)).not.toContain("position 35");
  });
});
