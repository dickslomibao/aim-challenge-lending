import { apiClient, jsonBody } from "@/lib/api/client";
import { isApiError } from "@/lib/api/errors";

import type { ApplicationDetailDto } from "./api";
import type { ApplicationFormValues } from "./schema";
import type {
  CreateResult,
  InfoItem,
  RecommendationOutcome,
  SignatureChannel,
  StepResult,
} from "./types";

/**
 * Submits an application; the API decides it at once. The submit key is chosen once per form, so
 * a retry after a dropped response returns the same application (spec "Repeated submit").
 */
export async function createApplication(
  values: ApplicationFormValues,
  submitKey: string,
): Promise<CreateResult> {
  try {
    const created = await apiClient<ApplicationDetailDto>("/applications", {
      method: "POST",
      body: jsonBody({ ...values, submitKey }),
    });
    return { ok: true, id: created.id, reference: created.reference, status: created.status };
  } catch (error) {
    if (!isApiError(error)) return { ok: false, reason: "unknown" };
    if (error.code === "validation")
      return { ok: false, reason: "validation", fieldErrors: error.errors };
    if (error.status === 403) return { ok: false, reason: "forbidden" };
    if (error.status === 409) return { ok: false, reason: "conflict" };
    return { ok: false, reason: "unknown" };
  }
}

/** Runs one after-approval step and maps its problem details for the page. */
async function step(path: string, body?: unknown): Promise<StepResult> {
  try {
    await apiClient<ApplicationDetailDto>(path, {
      method: "POST",
      body: jsonBody(body ?? {}),
    });
    return { ok: true };
  } catch (error) {
    if (!isApiError(error)) return { ok: false, reason: "unknown" };
    if (error.code === "validation")
      return { ok: false, reason: "validation", fieldErrors: error.errors };
    if (error.code === "maker_checker") return { ok: false, reason: "makerChecker" };
    if (error.code === "authority_exceeded") return { ok: false, reason: "authority" };
    if (error.status === 403) return { ok: false, reason: "forbidden" };
    if (error.status === 409) return { ok: false, reason: "conflict" };
    if (error.status === 503) return { ok: false, reason: "unavailable" };
    return { ok: false, reason: "unknown" };
  }
}

const at = (id: string) => `/applications/${encodeURIComponent(id)}`;

/** F1 step 4: send the disclosure for the borrower's acceptance and e-signature. */
export const sendForSignature = (id: string, channel: SignatureChannel) =>
  step(`${at(id)}/signature`, { channel });

/** F1 step 5 (maker): request booking; the API pays out to the borrower's chosen account. */
export const requestBooking = (id: string) => step(`${at(id)}/booking`, {});

/** F1 steps 5–6 (checker): book in core and disburse; also the retry after a failure. */
export const releaseBooking = (id: string) => step(`${at(id)}/booking/release`);

/** F2 step 3: record which documents were requested from the borrower. */
export const requestInfo = (id: string, items: InfoItem[]) =>
  step(`${at(id)}/info-requests`, { items });

/** F2 steps 4–5: record which requested documents arrived, and the verified income if read. */
export const recordInfoReceived = (id: string, items: InfoItem[], verifiedMonthlyIncome?: string) =>
  step(`${at(id)}/info-received`, {
    items,
    ...(verifiedMonthlyIncome ? { verifiedMonthlyIncome } : {}),
  });

/** F2: the officer's recommendation. */
export const recommend = (
  id: string,
  body: {
    outcome: RecommendationOutcome;
    amount?: string;
    tenorMonths?: number;
    reasonCode: string;
    note: string;
  },
) => step(`${at(id)}/recommendation`, body);

/** F2: the approver approves within their limit, declines or returns the recommendation. */
export const decideApproval = (
  id: string,
  action: "approve" | "decline" | "return",
  note?: string,
) => step(`${at(id)}/approval`, { action, ...(note ? { note } : {}) });
