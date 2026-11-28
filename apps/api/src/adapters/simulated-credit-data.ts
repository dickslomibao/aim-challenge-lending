import { Injectable } from '@nestjs/common';
import { APPLICANT_SEED } from '@whitebank/base';
import type {
  BureauReport,
  CoreCustomerProfile,
  CreditBureau,
  CustomerProfile,
  KycAmlCheck,
  KycAmlResult,
} from '@whitebank/contracts';

import { readSimulationMode, SimulatedService } from './simulation';

const { maria, joel, rosa } = APPLICANT_SEED;
/** Whole pesos for display. Formats the decimal string itself, never a float (ADR-003 R5). */
const pesoFormat = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 });
const peso = (amount: string) =>
  `₱${pesoFormat.format(amount as Intl.StringNumericLiteral)}`;

const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** Plain-text summary of a bureau report, built from every field it returns. */
export function describeBureauReport(r: BureauReport): string {
  if (r.file === 'none') return 'No bureau record';
  const history =
    r.file === 'thin'
      ? `Thin file: ${count(r.historyMonths, 'month', 'months')} of history`
      : `Full file: ${count(Math.floor(r.historyMonths / 12), 'year', 'years')} of history`;
  const conduct =
    r.defaultsLast12Months === 0 && r.missedPaymentsLast12Months === 0
      ? 'no defaults or missed payments'
      : [
          r.defaultsLast12Months > 0 &&
            count(r.defaultsLast12Months, 'default', 'defaults'),
          r.missedPaymentsLast12Months > 0 &&
            count(
              r.missedPaymentsLast12Months,
              'missed payment',
              'missed payments',
            ),
        ]
          .filter(Boolean)
          .join(' and ') + ' in the last 12 months';
  const debts =
    r.monthlyDebts === '0.00'
      ? 'no monthly debts'
      : `${peso(r.monthlyDebts)} monthly debts`;
  return `${history}, ${conduct}, ${debts}`;
}

/** Synthetic bureau files for the seeded applicants (F1, F2, sanctions case). */
const BUREAU: Record<string, BureauReport> = {
  [maria.id]: {
    file: 'full',
    historyMonths: 96,
    monthlyDebts: '6500.00',
    defaultsLast12Months: 0,
    missedPaymentsLast12Months: 0,
  },
  [joel.id]: {
    file: 'thin',
    historyMonths: 7,
    monthlyDebts: '2000.00',
    defaultsLast12Months: 0,
    missedPaymentsLast12Months: 0,
  },
  [rosa.id]: {
    file: 'full',
    historyMonths: 60,
    monthlyDebts: '0.00',
    defaultsLast12Months: 0,
    missedPaymentsLast12Months: 0,
  },
};

const NO_FILE: BureauReport = {
  file: 'none',
  historyMonths: 0,
  monthlyDebts: '0.00',
  defaultsLast12Months: 0,
  missedPaymentsLast12Months: 0,
};

/** SIMULATED credit bureau. Mode from `SIMULATED_BUREAU_MODE`. */
@Injectable()
export class SimulatedBureau extends SimulatedService implements CreditBureau {
  readonly key = 'bureau' as const;
  readonly port = 'CreditBureau';
  mode = readSimulationMode(process.env.SIMULATED_BUREAU_MODE);

  getReport(applicantId: string): Promise<BureauReport> {
    return this.answer(() => ({ ...(BUREAU[applicantId] ?? NO_FILE) }));
  }

  describe() {
    return [maria, joel, rosa].map(({ id, name }) => ({
      subject: name,
      response: describeBureauReport(BUREAU[id] ?? NO_FILE),
    }));
  }
}

const KYC: Record<string, KycAmlResult> = {
  [maria.id]: { identityVerified: true, watchlistHit: false },
  [joel.id]: { identityVerified: true, watchlistHit: false },
  [rosa.id]: { identityVerified: true, watchlistHit: true },
};

/** SIMULATED KYC and AML screening. Mode from `SIMULATED_KYC_MODE`. */
@Injectable()
export class SimulatedKycAml extends SimulatedService implements KycAmlCheck {
  readonly key = 'kycAml' as const;
  readonly port = 'KycAmlCheck';
  mode = readSimulationMode(process.env.SIMULATED_KYC_MODE);

  screen(applicantId: string): Promise<KycAmlResult> {
    return this.answer(() => ({
      ...(KYC[applicantId] ?? { identityVerified: false, watchlistHit: false }),
    }));
  }

  describe() {
    return [maria, joel, rosa].map(({ id, name }) => {
      const r = KYC[id];
      return {
        subject: name,
        response: `${r.identityVerified ? 'Identity verified' : 'Identity not verified'} · ${
          r.watchlistHit ? 'sanctions list hit' : 'no watchlist hit'
        }`,
      };
    });
  }
}

const CUSTOMERS: Record<string, CustomerProfile> = {
  [maria.id]: {
    customerSince: '2020-03-15',
    salaryMonthsLast6: 6,
    monthlySalary: '78000.00',
  },
  [rosa.id]: {
    customerSince: '2022-08-01',
    salaryMonthsLast6: 2,
    monthlySalary: null,
  },
};

/** SIMULATED core banking customer profile. Mode from `SIMULATED_CORE_MODE`, like the catalogue. */
@Injectable()
export class SimulatedCoreCustomer
  extends SimulatedService
  implements CoreCustomerProfile
{
  readonly key = 'coreCustomer' as const;
  readonly port = 'CoreCustomerProfile';
  mode = readSimulationMode(process.env.SIMULATED_CORE_MODE);

  getProfile(applicantId: string): Promise<CustomerProfile | null> {
    return this.answer(() => {
      const p = CUSTOMERS[applicantId];
      return p ? { ...p } : null;
    });
  }

  describe() {
    return [maria, joel, rosa].map(({ id, name }) => {
      const p = CUSTOMERS[id];
      if (!p) return { subject: name, response: 'No customer record' };
      const since = `Customer since ${p.customerSince.slice(0, 4)}`;
      const salary = p.monthlySalary
        ? `salary of ${peso(p.monthlySalary)} credited monthly`
        : 'irregular inflows';
      return { subject: name, response: `${since} · ${salary}` };
    });
  }
}
