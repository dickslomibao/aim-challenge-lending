import {
  CoreUnavailableError,
  SIMULATION_MODES,
  type SimulatedServiceKey,
  type SimulatedServiceView,
  type SimulationMode,
} from '@whitebank/contracts';

/** A mode from an env variable (ok | outage | timeout); anything else means ok. */
export function readSimulationMode(raw: string | undefined): SimulationMode {
  return SIMULATION_MODES.find((m) => m === raw) ?? 'ok';
}

/**
 * Base for every SIMULATED external service: a mode that triggers failures (challenge
 * engineering standard 9) and a plain-text description of its seeded responses.
 */
export abstract class SimulatedService {
  abstract readonly key: SimulatedServiceKey;
  abstract readonly port: string;
  mode: SimulationMode = 'ok';

  /** What the simulator returns for each seeded subject, for Configuration › Simulated services. */
  abstract describe(): { subject: string; response: string }[];

  view(): SimulatedServiceView {
    return {
      key: this.key,
      port: this.port,
      mode: this.mode,
      responses: this.describe(),
    };
  }

  /** Outage fails at once; timeout never answers, so the caller's deadline is what applies. */
  protected async answer<T>(value: () => T): Promise<T> {
    if (this.mode === 'outage') throw new CoreUnavailableError('outage');
    if (this.mode === 'timeout') return new Promise<never>(() => {});
    return value();
  }
}
