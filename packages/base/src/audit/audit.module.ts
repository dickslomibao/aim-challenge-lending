import { Module } from "@nestjs/common";

import { AccessModule } from "../access/access.module";
import { AuditController } from "./audit.controller";
import { AuditRecorderModule } from "./audit-recorder.module";

/** Compliance › Audit log API. Recording lives in AuditRecorderModule, which modules import. */
@Module({
  imports: [AccessModule, AuditRecorderModule],
  controllers: [AuditController],
})
export class AuditModule {}
