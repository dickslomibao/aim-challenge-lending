import { Injectable } from '@nestjs/common';
import {
  CoreUnavailableError,
  type CoreProduct,
  type CoreProductCatalog,
} from '@whitebank/contracts';

export const SIMULATION_MODES = ['ok', 'outage', 'timeout'] as const;
export type SimulationMode = (typeof SIMULATION_MODES)[number];

/** Products the simulated core knows (synthetic; code from the prototype). */
const CORE_PRODUCTS: CoreProduct[] = [
  { code: 'CORE-PL-01', name: 'Personal loan core product' },
];

/** `SIMULATED_CORE_MODE` (ok | outage | timeout); anything else means ok. */
export function readSimulationMode(
  raw = process.env.SIMULATED_CORE_MODE,
): SimulationMode {
  return SIMULATION_MODES.find((m) => m === raw) ?? 'ok';
}

/**
 * SIMULATED core banking product catalogue (challenge mechanics: no real providers). Implements
 * the CoreProductCatalog port, so a real core can replace it without touching the workflow.
 * `mode` triggers failures: `outage` fails at once; `timeout` never answers, like a hung core,
 * so the caller's own deadline (CORE_TIMEOUT_MS in the products service) is what gets tested.
 */
@Injectable()
export class SimulatedCoreCatalog implements CoreProductCatalog {
  mode: SimulationMode = readSimulationMode();

  async getProduct(code: string): Promise<CoreProduct | null> {
    if (this.mode === 'outage') throw new CoreUnavailableError('outage');
    if (this.mode === 'timeout') return new Promise<never>(() => {});
    return CORE_PRODUCTS.find((p) => p.code === code) ?? null;
  }
}
