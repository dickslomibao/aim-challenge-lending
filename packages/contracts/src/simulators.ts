/**
 * Control of the simulated external services (challenge engineering standard 9: each simulator
 * has a way to trigger failures). Implemented by the API's simulator registry; feature modules
 * reach it through this port so packages never import from apps.
 */
export const SIMULATED_SERVICE_KEYS = [
  "bureau",
  "kycAml",
  "coreCustomer",
  "coreCatalogue",
  "eSignature",
  "coreBooking",
] as const;
export type SimulatedServiceKey = (typeof SIMULATED_SERVICE_KEYS)[number];

export const SIMULATION_MODES = ["ok", "outage", "timeout"] as const;
export type SimulationMode = (typeof SIMULATION_MODES)[number];

export type SimulatedServiceView = {
  key: SimulatedServiceKey;
  /** Name of the port the simulator implements, e.g. "CreditBureau". */
  port: string;
  mode: SimulationMode;
  /** What the simulator returns for each seeded subject, as plain text. */
  responses: { subject: string; response: string }[];
};

export interface SimulatorControl {
  list(): SimulatedServiceView[];
  /** Sets the mode for the next call; returns the updated service, or null if the key is unknown. */
  setMode(key: string, mode: SimulationMode): SimulatedServiceView | null;
}

export const SIMULATOR_CONTROL = "SIMULATOR_CONTROL";
