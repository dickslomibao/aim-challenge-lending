import { createParamDecorator, ExecutionContext } from "@nestjs/common";

import type { Principal } from "./principal";

/** Injects the Principal set by PermissionsGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Principal =>
    ctx.switchToHttp().getRequest<{ principal: Principal }>().principal,
);
