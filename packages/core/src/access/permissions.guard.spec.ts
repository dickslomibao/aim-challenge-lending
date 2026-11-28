import { describe, expect, it } from "@jest/globals";
import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";

import { ProblemException } from "../errors/problem";
import { PermissionsGuard } from "./permissions.guard";
import { bearerToken, type Principal, type PrincipalLookup } from "./principal";

const leo: Principal = {
  id: "u-leo",
  tenantId: "t",
  name: "Leo Santiago",
  email: "leo@whitebank.test",
  roleKey: "tenantAdmin",
  permissions: ["users.view", "users.manage"],
};

function run(authorization: string | undefined, lookup: PrincipalLookup, required?: string) {
  const request: {
    principal?: Principal;
    header: (n: string) => string | undefined;
  } = {
    header: (name) => (name === "authorization" ? authorization : undefined),
  };
  const reflector = {
    getAllAndOverride: () => required,
  } as unknown as Reflector;
  const resolver = { resolve: () => Promise.resolve(lookup) };
  const guard = new PermissionsGuard(reflector, resolver);
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => undefined,
    getClass: () => undefined,
  } as unknown as ExecutionContext;
  return { request, result: guard.canActivate(context) };
}

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error instanceof ProblemException ? `${error.getStatus()} ${error.code}` : String(error);
  }
}

describe("bearerToken", () => {
  it("reads a Bearer token and ignores anything else", () => {
    expect(bearerToken("Bearer abc.def")).toBe("abc.def");
    expect(bearerToken("bearer abc")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeUndefined();
    expect(bearerToken(undefined)).toBeUndefined();
  });
});

describe("PermissionsGuard", () => {
  const active: PrincipalLookup = { status: "active", principal: leo };

  it("rejects a missing token (401 unauthenticated)", async () => {
    expect(await codeOf(run(undefined, active).result)).toBe("401 unauthenticated");
  });

  it("rejects an unknown or expired token (401 unauthenticated)", async () => {
    expect(await codeOf(run("Bearer x", { status: "unknown" }).result)).toBe("401 unauthenticated");
  });

  it("rejects an inactive user (401 user_inactive)", async () => {
    expect(await codeOf(run("Bearer x", { status: "inactive" }).result)).toBe("401 user_inactive");
  });

  it("rejects a missing permission key (403 forbidden)", async () => {
    expect(await codeOf(run("Bearer x", active, ["booking.check"]).result)).toBe("403 forbidden");
  });

  it("allows a held permission and attaches the principal", async () => {
    const { request, result } = run("Bearer x", active, ["users.manage"]);
    expect(await result).toBe(true);
    expect(request.principal).toBe(leo);
  });

  it("accepts any one of several permission keys", async () => {
    expect(await run("Bearer x", active, ["roles.view", "users.manage"]).result).toBe(true);
    expect(await codeOf(run("Bearer x", active, ["roles.view", "booking.check"]).result)).toBe(
      "403 forbidden",
    );
  });
});
