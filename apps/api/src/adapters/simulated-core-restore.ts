import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import { SimulatedCoreBooking } from './simulated-core-booking';

type Row = {
  key: string;
  customer_id: string;
  core_product_code: string;
  account_number: string;
  amount: string;
  tenor_months: number;
  rate: string;
  monthly_payment: string;
  value_date: string;
};

/**
 * SIMULATED core's memory across restarts. A real core keeps every loan account it opened; the
 * simulator holds them in memory, so at start-up it reloads the loans booked in it (account
 * number, the signed terms and the booking day) and can answer for them, such as their repayment
 * schedule. Only simulator set-up reads these rows; lending still reads schedules through the port.
 */
@Injectable()
export class SimulatedCoreRestore implements OnApplicationBootstrap {
  private readonly log = new Logger(SimulatedCoreRestore.name);

  constructor(
    private readonly db: DataSource,
    private readonly core: SimulatedCoreBooking,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const rows = await this.db.query<Row[]>(
        `SELECT b.id AS key, a.applicant_id AS customer_id, p.core_product_code,
                b.core_account_number AS account_number,
                g.disclosure->>'amount' AS amount, (g.disclosure->>'tenorMonths')::int AS tenor_months,
                g.disclosure->>'rate' AS rate, g.disclosure->>'monthlyPayment' AS monthly_payment,
                to_char(COALESCE(b.booked_at, b.requested_at) AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD')
                  AS value_date
           FROM bookings b
           JOIN applications a ON a.id = b.application_id
           JOIN product_versions v ON v.id = a.product_version_id
           JOIN products p ON p.id = v.product_id
           JOIN loan_agreements g ON g.application_id = b.application_id
          WHERE b.core_account_number IS NOT NULL`,
      );
      this.core.restore(
        rows.map((r) => ({
          key: r.key,
          customerId: r.customer_id,
          coreProductCode: r.core_product_code,
          accountNumber: r.account_number,
          amount: r.amount,
          tenorMonths: r.tenor_months,
          rate: r.rate,
          monthlyPayment: r.monthly_payment,
          valueDate: r.value_date,
        })),
      );
      if (rows.length)
        this.log.log(`Simulated core reloaded ${rows.length} loan account(s).`);
    } catch (error) {
      // A database that is not migrated yet has nothing to reload.
      this.log.warn(
        `Simulated core could not reload loan accounts: ${String(error)}`,
      );
    }
  }
}
