import "server-only";

import { apiFetch } from "@/lib/api/server";

import {
  applicationsPagePath,
  closingPagePath,
  toApplicationDetail,
  type ApplicantDto,
  type ApplicationDetailDto,
  type ApplicationsPageDto,
  type ApplicationsView,
  type ApplicationSummaryDto,
  type ClosingView,
} from "./api";
import { type ApplicationDetail, type ClosingList, type NextStepCounts } from "./types";

/** Server-side loaders used by the pages to prefetch (ADR-002 R1). */
export const getApplications = () => apiFetch<ApplicationSummaryDto[]>("/applications");

/** Server loaders for one page of a list, for the view in the URL. */
export const getApplicationsPage = (view: ApplicationsView) =>
  apiFetch<ApplicationsPageDto>(applicationsPagePath(view));
export const getClosingPage = (list: ClosingList, view: ClosingView) =>
  apiFetch<ApplicationsPageDto>(closingPagePath(list, view));

export async function getApplication(id: string): Promise<ApplicationDetail> {
  return toApplicationDetail(
    await apiFetch<ApplicationDetailDto>(`/applications/${encodeURIComponent(id)}`),
  );
}

export const getApplicants = () => apiFetch<ApplicantDto[]>("/applicants");

/** Sidebar counts of cases waiting for the caller. */
export const getNextSteps = () => apiFetch<NextStepCounts>("/applications/next-steps");
