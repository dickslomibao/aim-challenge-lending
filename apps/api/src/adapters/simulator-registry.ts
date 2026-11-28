import { Injectable } from '@nestjs/common';
import type {
  SimulatedServiceView,
  SimulationMode,
  SimulatorControl,
} from '@whitebank/contracts';

import { SimulatedCoreCatalog } from './simulated-core-catalog';
import {
  SimulatedBureau,
  SimulatedCoreCustomer,
  SimulatedKycAml,
} from './simulated-credit-data';
import type { SimulatedService } from './simulation';

/**
 * All simulators and their modes. In memory, per process: a restart returns each to the mode
 * from its env variable, which is acceptable for simulated services in a demo.
 */
@Injectable()
export class SimulatorRegistry implements SimulatorControl {
  private readonly services: SimulatedService[];

  constructor(
    bureau: SimulatedBureau,
    kycAml: SimulatedKycAml,
    coreCustomer: SimulatedCoreCustomer,
    coreCatalogue: SimulatedCoreCatalog,
  ) {
    this.services = [bureau, kycAml, coreCustomer, coreCatalogue];
  }

  list(): SimulatedServiceView[] {
    return this.services.map((s) => s.view());
  }

  setMode(key: string, mode: SimulationMode): SimulatedServiceView | null {
    const service = this.services.find((s) => s.key === key);
    if (!service) return null;
    service.mode = mode;
    return service.view();
  }
}
