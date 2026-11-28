import { CoreUnavailableError } from '@whitebank/contracts';

import {
  readSimulationMode,
  SimulatedCoreCatalog,
} from './simulated-core-catalog';

describe('SimulatedCoreCatalog', () => {
  it('returns a known core product and null for an unknown code', async () => {
    const core = new SimulatedCoreCatalog();
    core.mode = 'ok';
    await expect(core.getProduct('CORE-PL-01')).resolves.toEqual({
      code: 'CORE-PL-01',
      name: 'Personal loan core product',
    });
    await expect(core.getProduct('CORE-XX-99')).resolves.toBeNull();
  });

  it('fails at once in outage mode', async () => {
    const core = new SimulatedCoreCatalog();
    core.mode = 'outage';
    await expect(core.getProduct('CORE-PL-01')).rejects.toEqual(
      new CoreUnavailableError('outage'),
    );
  });

  it('never answers in timeout mode, like a hung core', async () => {
    const core = new SimulatedCoreCatalog();
    core.mode = 'timeout';
    const outcome = await Promise.race([
      core.getProduct('CORE-PL-01').then(() => 'answered'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting'), 50)),
    ]);
    expect(outcome).toBe('still waiting');
  });

  it('reads the mode from SIMULATED_CORE_MODE, defaulting to ok', () => {
    expect(readSimulationMode('outage')).toBe('outage');
    expect(readSimulationMode('timeout')).toBe('timeout');
    expect(readSimulationMode(undefined)).toBe('ok');
    expect(readSimulationMode('broken')).toBe('ok');
  });
});
