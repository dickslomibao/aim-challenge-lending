/** Today's date for business rules (age, years as a customer), injectable so tests can fix it. */
export interface Clock {
  /** ISO date (YYYY-MM-DD) in the bank's time zone. */
  today(): string;
}

export const CLOCK = "CLOCK";

/** The bank's calendar day in Asia/Manila (the seeded bank's time zone). */
export const manilaClock: Clock = {
  today: () =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Manila",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
};

/** A clock stuck on one day, for tests. */
export const fixedClock = (date: string): Clock => ({ today: () => date });
