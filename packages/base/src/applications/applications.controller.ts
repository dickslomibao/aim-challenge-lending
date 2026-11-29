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

import { ApplicationsService } from "./applications.service";
import { BookingService } from "./booking.service";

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
    if (!created) res.status(200);
    return application;
  }

  @Get()
  @RequirePermission("application.view")
  @ApiQuery({
    name: "status",
    required: false,
    description: "Comma-separated statuses, e.g. signed,booking_requested",
  })
  list(@CurrentUser() me: Principal, @Query("status") status?: unknown) {
    return this.applications.list(me.tenantId, status);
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

  /** F1 step 4: the borrower accepts and e-signs the disclosure (the officer sends it). */
  @Post(":id/signature")
  @HttpCode(200)
  @RequirePermission("application.create")
  @ApiBody({ schema: { example: { channel: "email" } } })
  sign(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.booking.sign(me, id, body);
  }

  /** F1 step 5, maker: pre-booking checklist and a booking request. */
  @Post(":id/booking")
  @HttpCode(200)
  @RequirePermission("booking.create")
  @ApiBody({ schema: { example: { disbursementAccount: "001234567890" } } })
  requestBooking(@CurrentUser() me: Principal, @Param("id") id: string, @Body() body: unknown) {
    return this.booking.request(me, id, body);
  }

  /** F1 steps 5–6, checker: books in core and disburses; also the retry after a failure. */
  @Post(":id/booking/release")
  @HttpCode(200)
  @RequirePermission("booking.check")
  releaseBooking(@CurrentUser() me: Principal, @Param("id") id: string) {
    return this.booking.release(me, id);
  }
}
