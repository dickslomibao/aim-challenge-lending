/**
 * UI types for Configuration › Simulated services. Every external system in this release is a
 * simulation inside the solution (challenge mechanics); each has a failure switch.
 */
export const serviceKeys = [
  "bureau",
  "kycAml",
  "coreCustomer",
  "coreCatalogue",
  "eSignature",
  "coreBooking",
] as const;
export type ServiceKey = (typeof serviceKeys)[number];

export const serviceModes = ["ok", "outage", "timeout"] as const;
export type ServiceMode = (typeof serviceModes)[number];

/** What the simulator returns for one seeded applicant or product. */
export type SeededResponse = { subject: string; response: string };

export type SimulatedService = {
  key: ServiceKey;
  /** Port in packages/contracts the simulator implements, e.g. "CreditBureau". */
  port: string;
  mode: ServiceMode;
  responses: SeededResponse[];
};
