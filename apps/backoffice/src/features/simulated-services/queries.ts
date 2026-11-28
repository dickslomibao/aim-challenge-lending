import { queryOptions } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";

import { simulatedServicesKeys, toSimulatedServices, type SimulatedServiceDto } from "./api";

/** Browser-side query through the /api proxy, same key the page prefetches with. */
export const simulatedServicesQuery = queryOptions({
  queryKey: simulatedServicesKeys.list(),
  queryFn: async () =>
    toSimulatedServices(await apiClient<SimulatedServiceDto[]>("/simulated-services")),
});
