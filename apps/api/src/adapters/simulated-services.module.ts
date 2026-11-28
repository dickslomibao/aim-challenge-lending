import { Global, Module } from '@nestjs/common';
import {
  CORE_CUSTOMER_PROFILE,
  CORE_PRODUCT_CATALOG,
  CREDIT_BUREAU,
  KYC_AML_CHECK,
  SIMULATOR_CONTROL,
} from '@whitebank/contracts';

import { SimulatedCoreCatalog } from './simulated-core-catalog';
import {
  SimulatedBureau,
  SimulatedCoreCustomer,
  SimulatedKycAml,
} from './simulated-credit-data';
import { SimulatorRegistry } from './simulator-registry';

/**
 * Binds each port in @whitebank/contracts to its SIMULATED adapter. Swap a provider here to
 * use a real system; feature modules only know the port tokens.
 */
@Global()
@Module({
  providers: [
    SimulatedCoreCatalog,
    SimulatedBureau,
    SimulatedKycAml,
    SimulatedCoreCustomer,
    SimulatorRegistry,
    { provide: CORE_PRODUCT_CATALOG, useExisting: SimulatedCoreCatalog },
    { provide: CREDIT_BUREAU, useExisting: SimulatedBureau },
    { provide: KYC_AML_CHECK, useExisting: SimulatedKycAml },
    { provide: CORE_CUSTOMER_PROFILE, useExisting: SimulatedCoreCustomer },
    { provide: SIMULATOR_CONTROL, useExisting: SimulatorRegistry },
  ],
  exports: [
    CORE_PRODUCT_CATALOG,
    CREDIT_BUREAU,
    KYC_AML_CHECK,
    CORE_CUSTOMER_PROFILE,
    SIMULATOR_CONTROL,
    SimulatedCoreCatalog,
    SimulatorRegistry,
  ],
})
export class SimulatedServicesModule {}
