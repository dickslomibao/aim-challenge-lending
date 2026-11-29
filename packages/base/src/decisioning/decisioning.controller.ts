import { Body, Controller, Get, Param, Patch, UseGuards } from "@nestjs/common";
import { Inject } from "@nestjs/common";
import { ApiBearerAuth, ApiProperty } from "@nestjs/swagger";
import {
  SIMULATION_MODES,
  SIMULATOR_CONTROL,
  type SimulationMode,
  type SimulatorControl,
} from "@whitebank/contracts";
import {
  CurrentUser,
  PermissionsGuard,
  problems,
  RequirePermission,
  type Principal,
} from "@whitebank/core";
import { IsIn } from "class-validator";

import { AuditService } from "../audit/audit.service";
import { DecisioningService } from "./decisioning.service";

/** Read-only decision configuration (seeded rule set). */
@Controller("decisioning")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class DecisioningController {
  constructor(private readonly decisioning: DecisioningService) {}

  @Get("config")
  @RequirePermission("decisioning.view")
  config(@CurrentUser() me: Principal) {
    return this.decisioning.config(me.tenantId);
  }
}

/** PATCH /simulated-services/:key body. */
export class SetModeDto {
  @ApiProperty({ enum: SIMULATION_MODES, example: "outage" })
  @IsIn(SIMULATION_MODES, { context: { code: "mode_invalid" } })
  mode!: SimulationMode;
}

/**
 * The simulated external services and their failure switches (challenge engineering standard 9).
 * Reaches the API's simulator registry through the SimulatorControl port.
 */
@Controller("simulated-services")
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
export class SimulatedServicesController {
  constructor(
    @Inject(SIMULATOR_CONTROL) private readonly simulators: SimulatorControl,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermission("simulators.manage")
  list() {
    return this.simulators.list();
  }

  @Patch(":key")
  @RequirePermission("simulators.manage")
  async setMode(@CurrentUser() me: Principal, @Param("key") key: string, @Body() dto: SetModeDto) {
    const before = this.simulators.list().find((s) => s.key === key)?.mode;
    const service = this.simulators.setMode(key, dto.mode);
    if (!service) throw problems.notFound("Simulated service");
    // The switch is held in memory, so its audit event is written right after, in its own
    // transaction (AGENTS.md › Audit log).
    await this.audit.recordAlone({
      tenantId: me.tenantId,
      actorId: me.id,
      category: "simulator",
      action: "simulator.mode_changed",
      entity: { type: "simulated_service", id: service.key, label: service.port },
      detail: { before: { mode: before }, after: { mode: service.mode } },
    });
    return service;
  }
}
