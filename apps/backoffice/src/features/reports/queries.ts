import { queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import { funnelPath, reportsKeys, stalledCasesPath } from "./api";
import type { OriginationFunnel, Period, StallStage, StalledCase } from "./types";

/** Browser-side query through the /api proxy. Same key the page prefetches with. */
export const funnelQuery = (period: Period) =>
  queryOptions({
    queryKey: reportsKeys.funnel(period),
    queryFn: () => apiClient<OriginationFunnel>(funnelPath(period)),
  });

/** The cases waiting on one stalled step; fetched when its list opens. */
export const stalledCasesQuery = (period: Period, stage: StallStage) =>
  queryOptions({
    queryKey: reportsKeys.cases(period, stage),
    queryFn: () => apiClient<StalledCase[]>(stalledCasesPath(period, stage)),
  });
