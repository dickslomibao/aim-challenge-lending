import { queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import {
  applicationsKeys,
  toApplicationDetail,
  type ApplicantDto,
  type ApplicationDetailDto,
  type ApplicationSummaryDto,
} from "./api";
import {
  closingLists,
  type ClosingList,
  type NextStepCounts,
  type RepaymentSchedule,
  type ReviewReason,
} from "./types";

export type { NextStepCounts } from "./types";

/** Browser-side queries through the /api proxy. Same keys the pages prefetch with. */
export const applicationsQuery = queryOptions({
  queryKey: applicationsKeys.list(),
  queryFn: () => apiClient<ApplicationSummaryDto[]>("/applications"),
});

export const applicationQuery = (id: string) =>
  queryOptions({
    queryKey: applicationsKeys.detail(id),
    queryFn: async () =>
      toApplicationDetail(
        await apiClient<ApplicationDetailDto>(`/applications/${encodeURIComponent(id)}`),
      ),
  });

export const applicantsQuery = queryOptions({
  queryKey: applicationsKeys.applicants(),
  queryFn: () => apiClient<ApplicantDto[]>("/applicants"),
});

export const closingQuery = (list: ClosingList) =>
  queryOptions({
    queryKey: applicationsKeys.closing(list),
    queryFn: () =>
      apiClient<ApplicationSummaryDto[]>(`/applications?status=${closingLists[list].join(",")}`),
  });

/**
 * Sidebar counts. Under the `applications` keys, so every step mutation refreshes them; also
 * polled, because the next step is often someone else's action (a maker's request, a checker's
 * release).
 */
export const nextStepsQuery = queryOptions({
  queryKey: applicationsKeys.nextSteps(),
  queryFn: () => apiClient<NextStepCounts>("/applications/next-steps"),
  refetchInterval: 30_000,
});

/** Reason codes for the recommendation form (users with `terms.recommend`). */
export const reviewReasonsQuery = queryOptions({
  queryKey: applicationsKeys.reviewReasons(),
  queryFn: () => apiClient<ReviewReason[]>("/applications/review-reasons"),
  staleTime: Infinity,
});

/**
 * A booked loan's repayment schedule, read live from core by the API each time. Loaded only when
 * the tab opens; a core outage (503) is shown with Try again instead of retried automatically.
 */
export const scheduleQuery = (id: string) =>
  queryOptions({
    queryKey: applicationsKeys.schedule(id),
    queryFn: () => apiClient<RepaymentSchedule>(`/applications/${encodeURIComponent(id)}/schedule`),
    retry: false,
    staleTime: 0,
  });
