import { Injectable } from '@nestjs/common';
import type { CoreProduct, CoreProductCatalog } from '@whitebank/contracts';

import { readSimulationMode, SimulatedService } from './simulation';

export { SIMULATION_MODES, type SimulationMode } from '@whitebank/contracts';

/** Products the simulated core knows (synthetic; code from the prototype). */
const CORE_PRODUCTS: CoreProduct[] = [
  { code: 'CORE-PL-01', name: 'Personal loan core product' },
];

/** `SIMULATED_CORE_MODE` (ok | outage | timeout); anything else means ok. */
export function readCoreMode(raw = process.env.SIMULATED_CORE_MODE) {
  return readSimulationMode(raw);
}

/**
 * SIMULATED core banking product catalogue (challenge mechanics: no real providers). Implements
 * the CoreProductCatalog port, so a real core can replace it without touching the workflow.
 */
@Injectable()
export class SimulatedCoreCatalog
  extends SimulatedService
  implements CoreProductCatalog
{
  readonly key = 'coreCatalogue' as const;
  readonly port = 'CoreProductCatalog';
  mode = readCoreMode();

  getProduct(code: string): Promise<CoreProduct | null> {
    return this.answer(
      () => CORE_PRODUCTS.find((p) => p.code === code) ?? null,
    );
  }

  describe() {
    return CORE_PRODUCTS.map((p) => ({ subject: p.code, response: p.name }));
  }
}
