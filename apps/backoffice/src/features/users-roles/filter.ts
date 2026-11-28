import { compareAmounts } from "@/lib/money/money";
import type { Role, RoleKey, StaffUser } from "./types";

export type UserFilters = { query: string; role: RoleKey | "all" };

export const emptyFilters: UserFilters = { query: "", role: "all" };

/** Case-insensitive search on name or email, plus an optional role filter. */
export function filterUsers(users: StaffUser[], { query, role }: UserFilters): StaffUser[] {
  const q = query.trim().toLowerCase();
  return users.filter(
    (user) =>
      (role === "all" || user.role === role) &&
      (q === "" || user.name.toLowerCase().includes(q) || user.email.toLowerCase().includes(q)),
  );
}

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
