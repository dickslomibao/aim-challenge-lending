import { compareAmounts } from "@/lib/money/money";
import type { Role, StaffUser } from "./types";

export type RoleSummary = Role & { userCount: number; approvalLimits: string[] };

/** Per role: how many users hold it and, for approvers, the distinct limits in use (ascending). */
export function summarizeRoles(roles: Role[], users: StaffUser[]): RoleSummary[] {
  return roles.map((role) => {
    const members = users.filter((user) => user.role === role.key);
    const limits = members
      .map((user) => user.approvalLimit)
      .filter((limit): limit is string => limit !== null);
    return {
      ...role,
      userCount: members.length,
      approvalLimits: [...new Set(limits)].sort(compareAmounts),
    };
  });
}
