import { CanActivate, ExecutionContext, Inject, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";

import { problems } from "../errors/problem";
import { PERMISSION_KEY } from "./permission.decorator";
import {
  bearerToken,
  PRINCIPAL_RESOLVER,
  type Principal,
  type PrincipalResolver,
} from "./principal";

/**
 * Resolves the caller from the Bearer session token, rejects missing/invalid/inactive (401),
 * then checks the endpoint's permission key (403). Attaches `request.principal`.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(PRINCIPAL_RESOLVER) private readonly resolver: PrincipalResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { principal?: Principal }>();
    const token = bearerToken(request.header("authorization"));
    if (!token) throw problems.unauthenticated();

    const lookup = await this.resolver.resolve(token);
    if (lookup.status === "unknown")
      throw problems.unauthenticated("Session is invalid or expired.");
    if (lookup.status === "inactive") throw problems.userInactive();
    request.principal = lookup.principal;

    const required = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const held = new Set(lookup.principal.permissions);
    if (required?.length && !required.some((permission) => held.has(permission))) {
      throw problems.forbidden(required.join(" or "));
    }
    return true;
  }
}
