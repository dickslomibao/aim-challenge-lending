import type { ProductDto } from "./api";

/** The seeded Personal loan as the API returns it (packages/base products seed). Test fixture. */
export const mockProductDtos: ProductDto[] = [
  {
    code: "PL",
    name: "Personal loan",
    coreProduct: { code: "CORE-PL-01", name: "Personal loan core product" },
    coreAvailable: true,
    secured: false,
    minAmount: "20000.00",
    maxAmount: "500000.00",
    autoApproveMaxAmount: "300000.00",
    minTenorMonths: 6,
    maxTenorMonths: 36,
    channels: ["mobile", "web", "branch"],
    rates: { A: "1.20", B: "1.40", C: "1.60", D: "1.80", E: "2.00" },
    status: "published",
    version: 6,
    effectiveFrom: "2026-10-31T16:00:00.000Z",
  },
];
