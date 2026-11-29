import "server-only";

import type { QueryClient } from "@tanstack/react-query";

import { applicationsKeys } from "@/features/applications/api";
import { getApplications, getNextSteps } from "@/features/applications/data";
import { auditKeys } from "@/features/audit/api";
import { getChainStatus, getFirstAuditPage } from "@/features/audit/data";
import { noFilters, type AuditPage } from "@/features/audit/types";
import { defaultPeriod, previousPeriod, reportsKeys } from "@/features/reports/api";
import { getFunnel } from "@/features/reports/data";
import { simulatedServicesKeys } from "@/features/simulated-services/api";
import { getSimulatedServices } from "@/features/simulated-services/data";
import { usersRolesKeys } from "@/features/users-roles/api";
import { getUsers } from "@/features/users-roles/data";
import type { Session } from "@/lib/session/types";

import { manilaToday, monthPeriod } from "./months";
import { visibleWorkSteps } from "./steps";

/**
 * Prefetches, with the caller's identity (ADR-002 R1), only the data of the widgets this user
 * sees, under the same keys the features use (the sidebar badges share the next-step counts).
 */
export async function prefetchDashboard(queryClient: QueryClient, session: Session | null) {
  const permissions = session?.permissions ?? [];
  const has = (p: string) => permissions.includes(p);
  const period = defaultPeriod();
  const today = manilaToday(new Date());
  await Promise.all([
    visibleWorkSteps(permissions).length
      ? queryClient.prefetchQuery({ queryKey: applicationsKeys.nextSteps(), queryFn: getNextSteps })
      : null,
    has("application.view")
      ? queryClient.prefetchQuery({ queryKey: applicationsKeys.list(), queryFn: getApplications })
      : null,
    has("reports.view")
      ? Promise.all(
          // The last 30 days, the 30 before them (growth labels) and this month (daily chart).
          [period, previousPeriod(period), monthPeriod(today.slice(0, 7), today)].map((p) =>
            queryClient.prefetchQuery({
              queryKey: reportsKeys.funnel(p),
              queryFn: () => getFunnel(p),
            }),
          ),
        )
      : null,
    has("audit.view")
      ? Promise.all([
          queryClient.prefetchQuery({ queryKey: auditKeys.chain(), queryFn: getChainStatus }),
          // The audit log's first page, under its key: the latest activity on the Dashboard.
          queryClient.prefetchInfiniteQuery({
            queryKey: auditKeys.list(noFilters),
            queryFn: getFirstAuditPage,
            initialPageParam: null as number | null,
            getNextPageParam: (last: AuditPage) => last.nextBefore,
          }),
        ])
      : null,
    has("users.view")
      ? queryClient.prefetchQuery({ queryKey: usersRolesKeys.users(), queryFn: getUsers })
      : null,
    has("simulators.manage")
      ? queryClient.prefetchQuery({
          queryKey: simulatedServicesKeys.list(),
          queryFn: getSimulatedServices,
        })
      : null,
  ]);
}
