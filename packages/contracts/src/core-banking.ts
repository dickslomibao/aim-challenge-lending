/**
 * Core banking product catalogue (PRD section 3, principle P2): core owns servicing parameters;
 * lending references core products by code. A real core and the simulated one both implement
 * this, so the workflow never knows which it talks to.
 */
export type CoreProduct = {
  /** e.g. "CORE-PL-01" */
  code: string;
  name: string;
};

export interface CoreProductCatalog {
  /** The core product, or null if the core has no product with this code. */
  getProduct(code: string): Promise<CoreProduct | null>;
}

/** Nest injection token for the CoreProductCatalog implementation. */
export const CORE_PRODUCT_CATALOG = "CORE_PRODUCT_CATALOG";

/** The core banking system did not answer (outage or timeout). */
export class CoreUnavailableError extends Error {
  constructor(readonly reason: "outage" | "timeout") {
    super(`Core banking is unavailable (${reason}).`);
    this.name = "CoreUnavailableError";
  }
}

/**
 * Loan booking in core (PRD LND-BKG-002 to 004). Core owns the account once booked. Every call
 * carries the booking's idempotency key: repeating a key returns the first result and never
 * opens a second account or pays out twice.
 */
export type OpenLoanAccountRequest = {
  key: string;
  customerId: string;
  coreProductCode: string;
  /** Decimal strings (ADR-003 R5). */
  amount: string;
  tenorMonths: number;
  rate: string;
  monthlyPayment: string;
  /** The booking day (YYYY-MM-DD, the bank's calendar); due dates count from it. */
  valueDate: string;
};

/** One repayment instalment as core schedules it. Money as decimal strings (ADR-003 R5). */
export type Instalment = {
  number: number;
  /** YYYY-MM-DD */
  dueDate: string;
  payment: string;
  principal: string;
  interest: string;
  /** Principal left after this instalment. */
  balance: string;
};

export type DisbursementRequest = {
  key: string;
  accountNumber: string;
  amount: string;
  /** The borrower's deposit account the money goes to. */
  toAccount: string;
};

export interface CoreLoanBooking {
  openLoanAccount(request: OpenLoanAccountRequest): Promise<{ accountNumber: string }>;
  disburse(request: DisbursementRequest): Promise<{ reference: string }>;
  /**
   * The loan account's repayment schedule, as core keeps it (PRD P2: lending reads it live and
   * stores no copy). Null for an account core does not know.
   */
  getSchedule(accountNumber: string): Promise<Instalment[] | null>;
}

/** Nest injection token for the CoreLoanBooking implementation. */
export const CORE_LOAN_BOOKING = "CORE_LOAN_BOOKING";
