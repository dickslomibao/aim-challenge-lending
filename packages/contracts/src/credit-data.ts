/**
 * External data the credit decision reads (challenge mechanics: simulated bureau, KYC and AML,
 * core banking). Each port is implemented by a simulator in this release; a real provider can
 * replace it without changing the decision logic. Amounts are decimal strings.
 * All ports fail with `CoreUnavailableError` ("unavailable") on an outage; on a timeout they may
 * never answer, so callers apply their own deadline.
 */

/** Credit bureau report for one applicant. */
export type BureauReport = {
  file: "full" | "thin" | "none";
  historyMonths: number;
  /** Existing monthly debt payments, decimal string. */
  monthlyDebts: string;
  defaultsLast12Months: number;
  missedPaymentsLast12Months: number;
};

export interface CreditBureau {
  /** The applicant's report; a file of "none" when the bureau has no record. */
  getReport(applicantId: string): Promise<BureauReport>;
}

/** KYC and AML screening for one applicant. */
export type KycAmlResult = {
  identityVerified: boolean;
  watchlistHit: boolean;
};

export interface KycAmlCheck {
  screen(applicantId: string): Promise<KycAmlResult>;
}

/** What core banking knows about an existing customer. */
export type CustomerProfile = {
  /** ISO date the customer relationship started. */
  customerSince: string;
  /** Months in the last 6 with a salary credit. */
  salaryMonthsLast6: number;
  /** Monthly salary credited, decimal string, or null when irregular. */
  monthlySalary: string | null;
};

export interface CoreCustomerProfile {
  /** The profile, or null when the applicant is not a customer of the bank. */
  getProfile(applicantId: string): Promise<CustomerProfile | null>;
}

export const CREDIT_BUREAU = "CREDIT_BUREAU";
export const KYC_AML_CHECK = "KYC_AML_CHECK";
export const CORE_CUSTOMER_PROFILE = "CORE_CUSTOMER_PROFILE";
