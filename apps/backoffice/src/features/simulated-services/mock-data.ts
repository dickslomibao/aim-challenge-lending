import type { SimulatedServiceDto } from "./api";

/** The simulators as GET /simulated-services returns them (apps/api adapters). Test fixture. */
export const mockSimulatedServices: SimulatedServiceDto[] = [
  {
    key: "bureau",
    port: "CreditBureau",
    mode: "ok",
    responses: [
      {
        subject: "Maria Santos",
        response:
          "Full file: 8 years of history, no defaults or missed payments, ₱6,500 monthly debts",
      },
      {
        subject: "Joel Reyes",
        response:
          "Thin file: 1 credit card, 7 months of history, no defaults, ₱2,000 monthly debts",
      },
      {
        subject: "Rosa Villanueva",
        response: "Full file: 5 years of history, no defaults",
      },
    ],
  },
  {
    key: "kycAml",
    port: "KycAmlCheck",
    mode: "ok",
    responses: [
      { subject: "Maria Santos", response: "Identity verified · no watchlist hit" },
      { subject: "Joel Reyes", response: "Identity verified · no watchlist hit" },
      { subject: "Rosa Villanueva", response: "Identity verified · sanctions list hit" },
    ],
  },
  {
    key: "coreCustomer",
    port: "CoreCustomerProfile",
    mode: "ok",
    responses: [
      {
        subject: "Maria Santos",
        response: "Customer since 2020 · salary of ₱78,000 credited monthly for 24 months",
      },
      { subject: "Joel Reyes", response: "No customer record" },
      { subject: "Rosa Villanueva", response: "Customer since 2022 · irregular inflows" },
    ],
  },
  {
    key: "coreCatalogue",
    port: "CoreProductCatalog",
    mode: "ok",
    responses: [{ subject: "CORE-PL-01", response: "Personal loan core product" }],
  },
  {
    key: "eSignature",
    port: "ESignature",
    mode: "ok",
    responses: [
      {
        subject: "Any disclosure",
        response: "Signed by the borrower at once, with an envelope and an audit certificate.",
      },
    ],
  },
  {
    key: "coreBooking",
    port: "CoreLoanBooking",
    mode: "ok",
    responses: [
      {
        subject: "Any booking",
        response:
          "Opens a loan account and disburses; a repeated booking key returns the first result.",
      },
    ],
  },
];
