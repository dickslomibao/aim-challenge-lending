import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiQuery, ApiTags } from "@nestjs/swagger";
import { CurrentUser, PermissionsGuard, RequirePermission, type Principal } from "@whitebank/core";

import { AuditService } from "./audit.service";

/** Compliance › Audit log: search the bank's audit events and verify their chain. */
@Controller("audit-events")
@ApiTags("audit")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermission("audit.view")
  @ApiQuery({
    name: "category",
    required: false,
    description: "application, user, simulator or sign_in",
  })
  @ApiQuery({ name: "q", required: false, description: "Text in the actor, record or action" })
  @ApiQuery({ name: "from", required: false, description: "YYYY-MM-DD, inclusive (Manila time)" })
  @ApiQuery({ name: "to", required: false, description: "YYYY-MM-DD, inclusive (Manila time)" })
  @ApiQuery({ name: "page", required: false, description: "From 1 (default 1)" })
  @ApiQuery({ name: "pageSize", required: false, description: "10, 20, 30 or 50 (default 50)" })
  list(@CurrentUser() me: Principal, @Query() query: Record<string, unknown>) {
    return this.audit.list(me, query);
  }

  /** Declared before any `:id` route; recomputes the hash chain. */
  @Get("verify")
  @RequirePermission("audit.view")
  verify(@CurrentUser() me: Principal) {
    return this.audit.verify(me.tenantId);
  }
}
