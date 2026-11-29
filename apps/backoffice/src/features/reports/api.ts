import type { Period, StallStage } from "./types";

/** One query-key factory for the feature (ADR-002 R3). */
export const reportsKeys = {
  all: ["reports"] as const,
  funnel: (period: Period) => [...reportsKeys.all, "origination-funnel", period] as const,
  cases: (period: Period, stage: StallStage) =>
    [...reportsKeys.all, "origination-funnel", period, "cases", stage] as const,
};

export const funnelPath = ({ from, to }: Period) =>
  `/reports/origination-funnel?${new URLSearchParams({ from, to }).toString()}`;

export const stalledCasesPath = ({ from, to }: Period, stage: StallStage) =>
  `/reports/origination-funnel/cases?${new URLSearchParams({ stage, from, to }).toString()}`;

const manilaDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(date);

/** The period of the same length just before this one (for growth comparisons). */
export function previousPeriod({ from, to }: Period): Period {
  const day = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const length = Math.round((day(to) - day(from)) / 86_400_000) + 1;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { from: iso(day(from) - length * 86_400_000), to: iso(day(from) - 86_400_000) };
}

/** The default period: the last 30 days ending today in the bank's time zone. */
export function defaultPeriod(now: Date = new Date()): Period {
  const to = manilaDay(now);
  const [y, m, d] = to.split("-").map(Number);
  const from = new Date(Date.UTC(y, m - 1, d - 29)).toISOString().slice(0, 10);
  return { from, to };
}
