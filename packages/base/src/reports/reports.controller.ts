import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiQuery, ApiTags } from "@nestjs/swagger";
import { CurrentUser, PermissionsGuard, RequirePermission, type Principal } from "@whitebank/core";

import { ReportsService } from "./reports.service";

/** Reports (PRD LND-RPT-*). Read-only. */
@Controller("reports")
@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** Origination funnel: applications submitted in the period, by where they are now. */
  @Get("origination-funnel")
  @RequirePermission("reports.view")
  @ApiQuery({
    name: "from",
    required: false,
    description: "YYYY-MM-DD, inclusive (default: 29 days before to)",
  })
  @ApiQuery({
    name: "to",
    required: false,
    description: "YYYY-MM-DD, inclusive (default: today, Manila)",
  })
  originationFunnel(@CurrentUser() me: Principal, @Query() query: Record<string, unknown>) {
    return this.reports.originationFunnel(me, query);
  }

  /** The period's applications waiting on one stalled step; also needs application.view. */
  @Get("origination-funnel/cases")
  @RequirePermission("reports.view")
  @ApiQuery({
    name: "stage",
    required: true,
    description:
      "awaiting_review | awaiting_approval | not_signed | not_booked | booking_requested | booking_failed",
  })
  @ApiQuery({ name: "from", required: false, description: "YYYY-MM-DD, inclusive" })
  @ApiQuery({ name: "to", required: false, description: "YYYY-MM-DD, inclusive" })
  stalledCases(@CurrentUser() me: Principal, @Query() query: Record<string, unknown>) {
    return this.reports.stalledCases(me, query);
  }
}
