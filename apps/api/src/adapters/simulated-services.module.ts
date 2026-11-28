import { Global, Module } from '@nestjs/common';
import { CORE_PRODUCT_CATALOG } from '@whitebank/contracts';

import { SimulatedCoreCatalog } from './simulated-core-catalog';

/**
 * Binds each port in @whitebank/contracts to its SIMULATED adapter. Swap a provider here to
 * use a real system; feature modules only know the port tokens.
 */
@Global()
@Module({
  providers: [
    SimulatedCoreCatalog,
    { provide: CORE_PRODUCT_CATALOG, useExisting: SimulatedCoreCatalog },
  ],
  exports: [CORE_PRODUCT_CATALOG, SimulatedCoreCatalog],
})
export class SimulatedServicesModule {}
