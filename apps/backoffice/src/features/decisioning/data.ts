import "server-only";

import { apiFetch } from "@/lib/api/server";

import { toDecisioningConfig, type DecisioningConfigDto } from "./api";
import type { DecisioningConfig } from "./types";

/** Server-side loader used by the page to prefetch (ADR-002 R1). */
export async function getDecisioningConfig(): Promise<DecisioningConfig> {
  return toDecisioningConfig(await apiFetch<DecisioningConfigDto>("/decisioning/config"));
}
