import "server-only";

import { apiFetch } from "@/lib/api/server";

import { toSimulatedServices, type SimulatedServiceDto } from "./api";
import type { SimulatedService } from "./types";

/** Server-side loader used by the page to prefetch (ADR-002 R1). */
export async function getSimulatedServices(): Promise<SimulatedService[]> {
  return toSimulatedServices(await apiFetch<SimulatedServiceDto[]>("/simulated-services"));
}
