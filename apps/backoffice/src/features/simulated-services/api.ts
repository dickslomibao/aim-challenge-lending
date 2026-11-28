import {
  serviceKeys,
  serviceModes,
  type ServiceKey,
  type ServiceMode,
  type SimulatedService,
} from "./types";

/** Shape returned by GET /simulated-services (contracts SimulatedServiceView). */
export type SimulatedServiceDto = {
  key: string;
  port: string;
  mode: string;
  responses: { subject: string; response: string }[];
};

/** One query-key factory for the feature (ADR-002 R3). */
export const simulatedServicesKeys = {
  all: ["simulated-services"] as const,
  list: () => [...simulatedServicesKeys.all, "list"] as const,
};

const isKey = (v: string): v is ServiceKey => serviceKeys.some((k) => k === v);
const isMode = (v: string): v is ServiceMode => serviceModes.some((m) => m === v);

/** Services this backoffice does not know are left out rather than shown with raw keys. */
export const toSimulatedServices = (dtos: SimulatedServiceDto[]): SimulatedService[] =>
  dtos.flatMap((d) =>
    isKey(d.key) && isMode(d.mode)
      ? [{ key: d.key, port: d.port, mode: d.mode, responses: d.responses }]
      : [],
  );
