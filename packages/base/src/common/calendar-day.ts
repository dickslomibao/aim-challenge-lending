const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A real calendar day ("2026-02-30" is not): the parts survive a round trip through Date. */
export function isCalendarDay(value: string): boolean {
  const m = DAY.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** "2026-11-29" minus n days, as YYYY-MM-DD. */
export function daysBefore(value: string, n: number): string {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}
