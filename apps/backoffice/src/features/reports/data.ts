import "server-only";

import { apiFetch } from "@/lib/api/server";

import { funnelPath } from "./api";
import type { OriginationFunnel, Period } from "./types";

/** Server-side loader the page prefetches with (ADR-002 R1). */
export function getFunnel(period: Period): Promise<OriginationFunnel> {
  return apiFetch<OriginationFunnel>(funnelPath(period));
}
