export type DayPart = "morning" | "afternoon" | "evening";

/**
 * Part of the day in the bank's time zone (Asia/Manila), for the Dashboard greeting:
 * morning 05:00-11:59, afternoon 12:00-17:59, evening otherwise.
 */
export function dayPart(now: Date): DayPart {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Asia/Manila",
    }).format(now),
  );
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}
