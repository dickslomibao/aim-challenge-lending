import { Module } from "@nestjs/common";

import { AccessModule } from "../access/access.module";
import { AuditRecorderModule } from "../audit/audit-recorder.module";
import { CLOCK, manilaClock } from "../common/clock";
import { ApplicationEvents } from "./application-events";
import { ApplicantsController, ApplicationsController } from "./applications.controller";
import { ApplicationsService } from "./applications.service";
import { BookingService } from "./booking.service";
import { ReferralService } from "./referral.service";

/**
 * Loan applications and their automated decision. Needs the `CREDIT_BUREAU`, `KYC_AML_CHECK`
 * and `CORE_CUSTOMER_PROFILE` providers for the decision, and `E_SIGNATURE` and
 * `CORE_LOAN_BOOKING` after approval, from the app (simulators in apps/api).
 */
@Module({
  imports: [AccessModule, AuditRecorderModule],
  controllers: [ApplicantsController, ApplicationsController],
  providers: [
    ApplicationEvents,
    ApplicationsService,
    BookingService,
    ReferralService,
    { provide: CLOCK, useValue: manilaClock },
  ],
})
export class ApplicationsModule {}
