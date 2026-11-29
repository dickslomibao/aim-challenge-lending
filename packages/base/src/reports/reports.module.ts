import { Module } from "@nestjs/common";

import { AccessModule } from "../access/access.module";
import { CLOCK, manilaClock } from "../common/clock";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";

/** Reports (PRD LND-RPT-*): read-only views over the bank's applications. */
@Module({
  imports: [AccessModule],
  controllers: [ReportsController],
  providers: [ReportsService, { provide: CLOCK, useValue: manilaClock }],
})
export class ReportsModule {}
