import "server-only";

import { apiFetch } from "@/lib/api/server";

import {
  toApplicationDetail,
  type ApplicantDto,
  type ApplicationDetailDto,
  type ApplicationSummaryDto,
} from "./api";
import {
  closingLists,
  type ApplicationDetail,
  type ClosingList,
  type NextStepCounts,
} from "./types";

/** Server-side loaders used by the pages to prefetch (ADR-002 R1). */
export const getApplications = () => apiFetch<ApplicationSummaryDto[]>("/applications");

/** One closing work list, filtered by status in the API. */
export const getClosingList = (list: ClosingList) =>
  apiFetch<ApplicationSummaryDto[]>(`/applications?status=${closingLists[list].join(",")}`);

export async function getApplication(id: string): Promise<ApplicationDetail> {
  return toApplicationDetail(
    await apiFetch<ApplicationDetailDto>(`/applications/${encodeURIComponent(id)}`),
  );
}

export const getApplicants = () => apiFetch<ApplicantDto[]>("/applicants");

/** Sidebar counts of cases waiting for the caller. */
export const getNextSteps = () => apiFetch<NextStepCounts>("/applications/next-steps");
