import { Module } from "@nestjs/common";

import { AccessModule } from "../access/access.module";
import { AuditRecorderModule } from "../audit/audit-recorder.module";
import { DecisioningController, SimulatedServicesController } from "./decisioning.controller";
import { DecisioningService } from "./decisioning.service";

/**
 * Decision configuration and the simulated-services switches. Needs a `SIMULATOR_CONTROL`
 * provider from the app (the simulator registry in apps/api).
 */
@Module({
  imports: [AccessModule, AuditRecorderModule],
  controllers: [DecisioningController, SimulatedServicesController],
  providers: [DecisioningService],
})
export class DecisioningModule {}
