import type { ApplicationSummary, NextStepCounts } from "@/features/applications/types";
import { compareAmounts } from "@/lib/money/money";

/**
 * The work steps on the Dashboard (spec "Work steps"): the next-step count each reads, the
 * permissions that let a user act on it (any of), and the list it opens.
 */
export const workSteps = [
  { key: "offers", count: "applications", anyOf: ["application.create"], href: "/applications" },
  { key: "referrals", count: "workQueues", anyOf: ["terms.recommend"], href: "/work/queues" },
  // Cases this user recommended, now awaiting an approver: counted from the application list.
  { key: "withApprover", count: "list", anyOf: ["terms.recommend"], href: "/applications" },
  { key: "approvals", count: "approvals", anyOf: ["application.approve"], href: "/work/approvals" },
  // Awaiting approval but over this approver's authority: another approver decides.
  { key: "aboveLimit", count: "list", anyOf: ["application.approve"], href: "/work/approvals" },
  // Referred, still waiting for an officer's recommendation: what reaches approvers next.
  { key: "comingUp", count: "list", anyOf: ["application.approve"], href: "/applications" },
  {
    key: "bookings",
    count: "booking",
    anyOf: ["booking.create", "booking.check"],
    href: "/closing/booking",
  },
  // Bookings this maker requested, waiting for the checker to release them.
  { key: "withChecker", count: "list", anyOf: ["booking.create"], href: "/closing/booking" },
  {
    key: "failed",
    count: "bookingExceptions",
    anyOf: ["booking.check"],
    href: "/closing/exceptions",
  },
] as const satisfies readonly {
  key: string;
  count: keyof NextStepCounts | "list";
  anyOf: readonly string[];
  href: string;
}[];

export type WorkStep = (typeof workSteps)[number];

/** The steps this user can act on (they also need application.view to open the lists). */
export const visibleWorkSteps = (permissions: readonly string[]): WorkStep[] =>
  permissions.includes("application.view")
    ? workSteps.filter((s) => s.anyOf.some((p) => permissions.includes(p)))
    : [];

/** The amount an approver decides on: the recommended counter-offer, else the request. */
const decidedAmount = (a: ApplicationSummary) => a.recommendation?.amount ?? a.amount;

/**
 * The counts read from the application list, for the signed-in user: "with an approver" (cases
 * awaiting approval this user recommended; the list names the recommender, so this matches their
 * name), "above your limit" (awaiting approval, over their authority limit) and "coming up"
 * (referred, no recommendation yet) and "with the checker" (bookings this user requested, not
 * yet released; matched by name).
 */
export function listCount(
  key: WorkStep["key"],
  applications: readonly ApplicationSummary[],
  user: { name: string; authorityLimit: string | null },
): number {
  const awaiting = applications.filter((a) => a.status === "recommended");
  if (key === "withApprover")
    return awaiting.filter((a) => a.recommendation?.by === user.name).length;
  if (key === "aboveLimit")
    return awaiting.filter(
      (a) =>
        a.recommendation?.by !== user.name &&
        (user.authorityLimit === null || compareAmounts(decidedAmount(a), user.authorityLimit) > 0),
    ).length;
  if (key === "comingUp") return applications.filter((a) => a.status === "referred").length;
  if (key === "withChecker")
    return applications.filter(
      (a) => a.status === "booking_requested" && a.booking?.requestedBy === user.name,
    ).length;
  return 0;
}
