import { channels, type Channel, type LoanProduct, type RiskGrade } from "./types";

/** Shape returned by the API (packages/base ProductView). Amounts and rates are decimal strings. */
export type ProductDto = {
  code: string;
  name: string;
  coreProduct: { code: string; name: string | null };
  coreAvailable: boolean;
  secured: boolean;
  minAmount: string;
  maxAmount: string;
  autoApproveMaxAmount: string;
  minTenorMonths: number;
  maxTenorMonths: number;
  channels: string[];
  rates: Partial<Record<RiskGrade, string>>;
  status: "published";
  version: number;
  effectiveFrom: string;
};

/** One query-key factory for the feature (ADR-002 R3). */
export const productsKeys = {
  all: ["products"] as const,
  list: () => [...productsKeys.all, "list"] as const,
  detail: (code: string) => [...productsKeys.all, "detail", code] as const,
};

const isChannel = (value: string): value is Channel => channels.some((c) => c === value);

/** Unknown channels from a newer API are dropped rather than shown as raw keys. */
export const toLoanProduct = (dto: ProductDto): LoanProduct => ({
  ...dto,
  channels: dto.channels.filter(isChannel),
});
