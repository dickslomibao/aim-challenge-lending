/** Months for the Dashboard's daily charts, in the bank's calendar (Asia/Manila). */

/** Today in Manila, YYYY-MM-DD. */
export const manilaToday = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);

/** The current month and the eleven before it, newest first, as YYYY-MM. */
export function recentMonths(today: string, count = 12): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y!, m! - 1 - i, 1));
    return d.toISOString().slice(0, 7);
  });
}

/** A month as a period: its first day to its last day, or to today for the current month. */
export function monthPeriod(month: string, today: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to: last < today ? last : today };
}
