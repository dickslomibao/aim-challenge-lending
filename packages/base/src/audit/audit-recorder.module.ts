import { Module } from "@nestjs/common";

import { AuditService } from "./audit.service";

/**
 * Provides `AuditService` to the modules that record actions (access, applications, simulated
 * services). It imports nothing, so AccessModule can use it without a cycle.
 */
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditRecorderModule {}
