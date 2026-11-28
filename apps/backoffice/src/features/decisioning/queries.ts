import { queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import { decisioningKeys, toDecisioningConfig, type DecisioningConfigDto } from "./api";

/** Browser-side query through the /api proxy, same key the page prefetches with. */
export const decisioningConfigQuery = queryOptions({
  queryKey: decisioningKeys.config(),
  queryFn: async () =>
    toDecisioningConfig(await apiClient<DecisioningConfigDto>("/decisioning/config")),
});
