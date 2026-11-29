import { Global, Module } from '@nestjs/common';
import {
  CORE_CUSTOMER_PROFILE,
  CORE_LOAN_BOOKING,
  CORE_PRODUCT_CATALOG,
  E_SIGNATURE,
  CREDIT_BUREAU,
  KYC_AML_CHECK,
  SIMULATOR_CONTROL,
} from '@whitebank/contracts';

import { SimulatedCoreBooking } from './simulated-core-booking';
import { SimulatedCoreCatalog } from './simulated-core-catalog';
import { SimulatedCoreRestore } from './simulated-core-restore';
import {
  SimulatedBureau,
  SimulatedCoreCustomer,
  SimulatedKycAml,
} from './simulated-credit-data';
import { SimulatedESignature } from './simulated-e-signature';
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
    SimulatedESignature,
    SimulatedCoreBooking,
    SimulatedCoreRestore,
    SimulatorRegistry,
    { provide: CORE_PRODUCT_CATALOG, useExisting: SimulatedCoreCatalog },
    { provide: CREDIT_BUREAU, useExisting: SimulatedBureau },
    { provide: KYC_AML_CHECK, useExisting: SimulatedKycAml },
    { provide: CORE_CUSTOMER_PROFILE, useExisting: SimulatedCoreCustomer },
    { provide: E_SIGNATURE, useExisting: SimulatedESignature },
    { provide: CORE_LOAN_BOOKING, useExisting: SimulatedCoreBooking },
    { provide: SIMULATOR_CONTROL, useExisting: SimulatorRegistry },
  ],
  exports: [
    CORE_PRODUCT_CATALOG,
    CREDIT_BUREAU,
    KYC_AML_CHECK,
    CORE_CUSTOMER_PROFILE,
    E_SIGNATURE,
    CORE_LOAN_BOOKING,
    SIMULATOR_CONTROL,
    SimulatedCoreCatalog,
    SimulatedCoreBooking,
    SimulatedESignature,
    SimulatedCoreRestore,
    SimulatorRegistry,
  ],
})
export class SimulatedServicesModule {}
