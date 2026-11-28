import { apiClient, jsonBody } from "@/lib/api/client";

import type { SimulatedServiceDto } from "./api";
import type { ServiceKey, ServiceMode } from "./types";

/** Switches a simulated service; the API answers with the updated service. */
export function setServiceMode(key: ServiceKey, mode: ServiceMode) {
  return apiClient<SimulatedServiceDto>(`/simulated-services/${key}`, {
    method: "PATCH",
    body: jsonBody({ mode }),
  });
}
