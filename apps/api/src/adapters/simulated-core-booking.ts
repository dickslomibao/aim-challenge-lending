import { Injectable } from '@nestjs/common';
import {
  CoreUnavailableError,
  type CoreLoanBooking,
  type DisbursementRequest,
  type Instalment,
  type OpenLoanAccountRequest,
} from '@whitebank/contracts';

import { buildAddOnSchedule } from './repayment-schedule';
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
      const accountNumber = `LN-${String(this.nextAccount()).padStart(8, '0')}`;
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

  /**
   * Accounts core already holds (a real core keeps them; this simulator reloads them at start-up
   * from the loans booked in it). Keys it knows are left as they are.
   */
  restore(accounts: (OpenLoanAccountRequest & { accountNumber: string })[]) {
    for (const account of accounts)
      if (!this.accounts.has(account.key))
        this.accounts.set(account.key, account);
  }

  /** The next account number, after any restored ones, so numbers never repeat. */
  private nextAccount() {
    const used = [...this.accounts.values()].map(
      (a) => Number(a.accountNumber.replace(/\D/g, '')) || 0,
    );
    return Math.max(0, ...used) + 1;
  }

  /**
   * The schedule core keeps for an account it opened, calculated from the terms and booking day of
   * its first opening (a retried key keeps them). Same outage and timeout behaviour as booking.
   */
  getSchedule(accountNumber: string): Promise<Instalment[] | null> {
    return this.run(() => {
      const account = [...this.accounts.values()].find(
        (a) => a.accountNumber === accountNumber,
      );
      return account ? buildAddOnSchedule(account) : null;
    });
  }

  /** One summary row for the accounts, not one row each: the list grows with every booking. */
  describe() {
    const opened = this.accounts.size;
    const latest = `LN-${String(this.nextAccount() - 1).padStart(8, '0')}`;
    return [
      {
        subject: 'Any booking',
        response:
          "Opens a loan account and disburses; a repeated booking key returns the first result. Keeps each account's add-on repayment schedule.",
      },
      {
        subject: 'Accounts opened',
        response: opened === 0 ? 'None yet' : `${opened} (latest ${latest})`,
      },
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
