import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiBody, ApiQuery, ApiTags } from "@nestjs/swagger";
import { CurrentUser, PermissionsGuard, RequirePermission, type Principal } from "@whitebank/core";
import type { Response } from "express";

import { wantsPage } from "../common/paging";
import { ApplicationsService } from "./applications.service";
import { BookingService } from "./booking.service";
import { ReferralService } from "./referral.service";

/** Seeded applicants a loan officer can apply for. */
@Controller("applicants")
@ApiTags("applications")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class ApplicantsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  @RequirePermission("application.create")
  list(@CurrentUser() me: Principal) {
    return this.applications.applicants(me.tenantId);
  }
}

/** Loan applications: capture with an automated decision, and reading them back. */
@Controller("applications")
@ApiTags("applications")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class ApplicationsController {
  constructor(
    private readonly applications: ApplicationsService,
    private readonly booking: BookingService,
    private readonly referral: ReferralService,
  ) {}

  /**
   * Validates, decides and stores an application. 201 when created; 200 with the same
   * application when the submit key was already used for this request.
   */
  @Post()
  @HttpCode(201)
  @RequirePermission("application.create")
  @ApiBody({
    schema: {
      example: {
        submitKey: "8b0c8a52-4c55-4a8f-9a59-0d3c8f2c1a11",
        applicantId: "50000000-0000-4000-8000-000000000001",
        productCode: "PL",
        amount: "150000.00",
        tenorMonths: 24,
        purpose: "Home improvement",
        monthlyIncome: "78000.00",
        consents: { creditCheck: true, dataProcessing: true, terms: true },
      },
    },
  })
  async create(
    @CurrentUser() me: Principal,
    // Validated field by field in the service so one response lists every field error.
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { created, application } = await this.applications.create(me, body);
    if (!created) {
      res.status(200);
      return application;
    }
    // F1 step 4 is automatic: an auto-approved offer goes straight to the borrower to e-sign.
    if (application.status !== "approved") return application;
    await this.booking.sendOnApproval(me.tenantId, application.id);
    return this.applications.get(me.tenantId, application.id);
  }

  @Get()
  @RequirePermission("application.view")
  @ApiQuery({
    name: "status",
    required: false,
    description: "Comma-separated statuses, e.g. signed,booking_requested",
  })
  @ApiQuery({ name: "page", required: false, description: "Paged form: from 1" })
  @ApiQuery({ name: "pageSize", required: false, description: "Paged form: 10, 20, 30 or 50" })
  @ApiQuery({ name: "q", required: false, description: "Paged form: reference or applicant" })
  @ApiQuery({ name: "product", required: false, description: "Paged form: product code" })
  @ApiQuery({ name: "from", required: false, description: "Paged form: YYYY-MM-DD (Manila)" })
  @ApiQuery({ name: "to", required: false, description: "Paged form: YYYY-MM-DD (Manila)" })
  @ApiQuery({ name: "limit", required: false, description: "Paged form: within or above" })
  /** With `page` or `pageSize`: one page with the total; without: the full list (Dashboard). */
  list(@CurrentUser() me: Principal, @Query() query: Record<string, unknown>) {
    return wantsPage(query)
      ? this.applications.listPage(me, query)
      : this.applications.list(me.tenantId, query.status);
  }

  /** Reason codes for the recommendation form. Declared before `:id`. */
  @Get("review-reasons")
  @RequirePermission("terms.recommend")
  reviewReasons() {
    return this.referral.reasons();
  }

  /** Sidebar counts: cases waiting for the caller's next step. Declared before `:id`. */
  @Get("next-steps")
  @RequirePermission("application.view")
  nextSteps(@CurrentUser() me: Principal) {
    return this.applications.nextSteps(me);
  }

  @Get(":id")
  @RequirePermission("application.view")
  get(@CurrentUser() me: Principal, @Param("id") id: string) {
    return this.applications.get(me.tenantId, id);
  }
  /** The booked loan's repayment schedule, read live from core and checked against the signed terms. */
  @Get(":id/schedule")
  @RequirePermission("application.view")
  schedule(@CurrentUser() me: Principal, @Param("id") id: string) {
    return this.booking.schedule(me, id);
  }

  /** F2 step 3 (loan officer): record which documents were requested, from the fixed list. */
  @Post(":id/info-requests")
  @HttpCode(200)
  @RequirePermission("terms.recommend")
  @ApiBody({ schema: { example: { items: ["bank_statements_3m"] } } })
  requestInfo(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.referral.requestInfo(me, id, body);
  }

  /** F2 steps 4–5: record which requested documents arrived, and optionally the verified income. */
  @Post(":id/info-received")
  @HttpCode(200)
  @RequirePermission("terms.recommend")
  @ApiBody({
    schema: { example: { items: ["bank_statements_3m"], verifiedMonthlyIncome: "60000.00" } },
  })
  infoReceived(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.referral.infoReceived(me, id, body);
  }

  /** F2: the officer's recommendation (approve, counter-offer or decline) with a reason. */
  @Post(":id/recommendation")
  @HttpCode(200)
  @RequirePermission("terms.recommend")
  @ApiBody({
    schema: {
      example: {
        outcome: "counter_offer",
        amount: "120000.00",
        tenorMonths: 36,
        reasonCode: "CO_THIN_FILE_LIMIT",
        note: "Thin file: lower amount while the history grows.",
      },
    },
  })
  recommend(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.referral.recommend(me, id, body);
  }

  /** F2: the approver approves within their limit, declines, or returns the recommendation. */
  @Post(":id/approval")
  @HttpCode(200)
  @RequirePermission("application.approve")
  @ApiBody({ schema: { example: { action: "approve" } } })
  decideApproval(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.referral.decide(me, id, body);
  }

  /** F1 step 4 retry: send again after the automatic send on approval failed. */
  @Post(":id/signature")
  @HttpCode(200)
  @RequirePermission("application.create")
  @ApiBody({ schema: { example: { channel: "email" } } })
  sign(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.booking.sign(me, id, body);
  }

  /** F1 step 5, maker: pre-booking checklist and a booking request to the borrower's account. */
  @Post(":id/booking")
  @HttpCode(200)
  @RequirePermission("booking.create")
  requestBooking(@CurrentUser() me: Principal, @Param("id") id: string) {
    return this.booking.request(me, id);
  }

  /** F1 steps 5–6, checker: books in core and disburses; also the retry after a failure. */
  @Post(":id/booking/release")
  @HttpCode(200)
  @RequirePermission("booking.check")
  releaseBooking(@CurrentUser() me: Principal, @Param("id") id: string) {
    return this.booking.release(me, id);
  }
}
