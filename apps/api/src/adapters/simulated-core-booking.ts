import { Injectable } from '@nestjs/common';
import {
  CoreUnavailableError,
  type CoreLoanBooking,
  type DisbursementRequest,
  type OpenLoanAccountRequest,
} from '@whitebank/contracts';

import { readSimulationMode, SimulatedService } from './simulation';

/**
 * SIMULATED core loan booking. Results are remembered by idempotency key, so a repeated key
 * returns the first account or disbursement. In timeout mode the work is done and the answer is
 * lost (never returned): the case an idempotent retry must survive.
 */
@Injectable()
export class SimulatedCoreBooking
  extends SimulatedService
  implements CoreLoanBooking
{
  readonly key = 'coreBooking' as const;
  readonly port = 'CoreLoanBooking';
  mode = readSimulationMode(process.env.SIMULATED_CORE_BOOKING_MODE);
  /** Opened accounts and disbursements by key; public for the e2e and unit checks. */
  readonly accounts = new Map<
    string,
    OpenLoanAccountRequest & { accountNumber: string }
  >();
  readonly disbursements = new Map<
    string,
    DisbursementRequest & { reference: string }
  >();

  openLoanAccount(request: OpenLoanAccountRequest) {
    return this.run(() => {
      const known = this.accounts.get(request.key);
      if (known) return { accountNumber: known.accountNumber };
      const accountNumber = `LN-${String(this.accounts.size + 1).padStart(8, '0')}`;
      this.accounts.set(request.key, { ...request, accountNumber });
      return { accountNumber };
    });
  }

  disburse(request: DisbursementRequest) {
    return this.run(() => {
      const known = this.disbursements.get(request.key);
      if (known) return { reference: known.reference };
      const reference = `DSB-${String(this.disbursements.size + 1).padStart(8, '0')}`;
      this.disbursements.set(request.key, { ...request, reference });
      return { reference };
    });
  }

  describe() {
    const opened = [...this.accounts.values()].map((a) => ({
      subject: a.accountNumber,
      response: `₱${a.amount} over ${a.tenorMonths} months for customer ${a.customerId}`,
    }));
    return [
      {
        subject: 'Any booking',
        response:
          'Opens a loan account and disburses; a repeated booking key returns the first result.',
      },
      ...opened,
    ];
  }

  /** Outage fails before any work; timeout does the work, then never answers. */
  private run<T>(work: () => T): Promise<T> {
    if (this.mode === 'outage')
      return Promise.reject(new CoreUnavailableError('outage'));
    if (this.mode === 'timeout') {
      work();
      return new Promise<never>(() => {});
    }
    return Promise.resolve(work());
  }
}
