import { APPLICANT_SEED } from '@whitebank/base';
import { CoreUnavailableError } from '@whitebank/contracts';

import { SimulatedCoreBooking } from './simulated-core-booking';
import { SimulatedCoreCatalog } from './simulated-core-catalog';
import {
  describeBureauReport,
  SimulatedBureau,
  SimulatedCoreCustomer,
  SimulatedKycAml,
} from './simulated-credit-data';
import { SimulatedESignature } from './simulated-e-signature';
import { SimulatorRegistry } from './simulator-registry';

const { maria, joel, rosa } = APPLICANT_SEED;
const pending = async (p: Promise<unknown>) =>
  Promise.race([
    p.then(() => 'answered'),
    new Promise((resolve) => setTimeout(() => resolve('still waiting'), 50)),
  ]);

describe('simulated credit data', () => {
  it('returns the seeded bureau files', async () => {
    const bureau = new SimulatedBureau();
    bureau.mode = 'ok';
    await expect(bureau.getReport(maria.id)).resolves.toMatchObject({
      file: 'full',
      defaultsLast12Months: 0,
      missedPaymentsLast12Months: 0,
      monthlyDebts: '6500.00',
    });
    await expect(bureau.getReport(joel.id)).resolves.toMatchObject({
      file: 'thin',
      historyMonths: 7,
      monthlyDebts: '2000.00',
    });
    await expect(bureau.getReport('unknown')).resolves.toMatchObject({
      file: 'none',
    });
  });

  it('flags Rosa on the sanctions list', async () => {
    const kyc = new SimulatedKycAml();
    kyc.mode = 'ok';
    await expect(kyc.screen(rosa.id)).resolves.toEqual({
      identityVerified: true,
      watchlistHit: true,
    });
    await expect(kyc.screen(maria.id)).resolves.toEqual({
      identityVerified: true,
      watchlistHit: false,
    });
  });

  it('knows Maria as a customer since 2020 with salary inflows, and Joel not at all', async () => {
    const core = new SimulatedCoreCustomer();
    core.mode = 'ok';
    await expect(core.getProfile(maria.id)).resolves.toEqual({
      customerSince: '2020-03-15',
      salaryMonthsLast6: 6,
      monthlySalary: '78000.00',
    });
    await expect(core.getProfile(joel.id)).resolves.toBeNull();
  });

  it('fails at once on an outage and never answers on a timeout', async () => {
    const bureau = new SimulatedBureau();
    bureau.mode = 'outage';
    await expect(bureau.getReport(maria.id)).rejects.toEqual(
      new CoreUnavailableError('outage'),
    );
    const kyc = new SimulatedKycAml();
    kyc.mode = 'timeout';
    expect(await pending(kyc.screen(maria.id))).toBe('still waiting');
  });

  it('describes seeded responses in plain text', () => {
    expect(new SimulatedBureau().describe()[1]).toEqual({
      subject: 'Joel Reyes',
      response:
        'Thin file: 7 months of history, no defaults or missed payments, ₱2,000 monthly debts',
    });
    expect(new SimulatedCoreCustomer().describe()[1]).toEqual({
      subject: 'Joel Reyes',
      response: 'No customer record',
    });
  });
});

describe('describeBureauReport', () => {
  const base = {
    file: 'full' as const,
    historyMonths: 30,
    monthlyDebts: '12345.50',
    defaultsLast12Months: 0,
    missedPaymentsLast12Months: 0,
  };

  it('reports defaults and missed payments from the data, and pesos without a float', () => {
    expect(
      describeBureauReport({
        ...base,
        defaultsLast12Months: 1,
        missedPaymentsLast12Months: 2,
      }),
    ).toBe(
      'Full file: 2 years of history, 1 default and 2 missed payments in the last 12 months, ₱12,346 monthly debts',
    );
    expect(
      describeBureauReport({ ...base, missedPaymentsLast12Months: 1 }),
    ).toBe(
      'Full file: 2 years of history, 1 missed payment in the last 12 months, ₱12,346 monthly debts',
    );
  });

  it('labels an applicant with no bureau file', () => {
    expect(
      describeBureauReport({ ...base, file: 'none', historyMonths: 0 }),
    ).toBe('No bureau record');
  });
});

describe('SimulatorRegistry', () => {
  const registry = () => {
    const bureau = new SimulatedBureau();
    const kyc = new SimulatedKycAml();
    const customer = new SimulatedCoreCustomer();
    const catalogue = new SimulatedCoreCatalog();
    const esign = new SimulatedESignature();
    const booking = new SimulatedCoreBooking();
    for (const s of [bureau, kyc, customer, catalogue, esign, booking])
      s.mode = 'ok';
    return {
      r: new SimulatorRegistry(
        bureau,
        kyc,
        customer,
        catalogue,
        esign,
        booking,
      ),
      bureau,
    };
  };

  it('lists the six services in order with their mode', () => {
    expect(
      registry()
        .r.list()
        .map((s) => [s.key, s.port, s.mode]),
    ).toEqual([
      ['bureau', 'CreditBureau', 'ok'],
      ['kycAml', 'KycAmlCheck', 'ok'],
      ['coreCustomer', 'CoreCustomerProfile', 'ok'],
      ['coreCatalogue', 'CoreProductCatalog', 'ok'],
      ['eSignature', 'ESignature', 'ok'],
      ['coreBooking', 'CoreLoanBooking', 'ok'],
    ]);
  });

  it('switches a service for the next call and ignores unknown keys', async () => {
    const { r, bureau } = registry();
    expect(r.setMode('bureau', 'outage')).toMatchObject({ mode: 'outage' });
    await expect(bureau.getReport(maria.id)).rejects.toBeInstanceOf(
      CoreUnavailableError,
    );
    expect(r.setMode('xyz', 'outage')).toBeNull();
  });
});
