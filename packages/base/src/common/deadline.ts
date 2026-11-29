import { CoreUnavailableError } from "@whitebank/contracts";

/** A positive whole number of milliseconds from an env value, else `fallback`. */
function readMs(raw: string | undefined, fallback: number): number {
  const ms = Number(raw);
  return Number.isInteger(ms) && ms > 0 ? ms : fallback;
}

/** How long a product read waits for the core catalogue, in ms (`CORE_TIMEOUT_MS`, default 3000). */
export function readCoreTimeoutMs(raw = process.env.CORE_TIMEOUT_MS): number {
  return readMs(raw, 3000);
}

/**
 * How long a decision waits for each external service (bureau, KYC and AML, core customer
 * profile), in ms (`DECISION_SERVICE_TIMEOUT_MS`, default 3000).
 */
export function readDecisionTimeoutMs(raw = process.env.DECISION_SERVICE_TIMEOUT_MS): number {
  return readMs(raw, 3000);
}

/** Resolves like `work`, or rejects with CoreUnavailableError('timeout') after `ms`. */
export async function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new CoreUnavailableError("timeout")), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** How long sending for e-signature waits for the service, in ms (`ESIGN_TIMEOUT_MS`, default 3000). */
export function readESignTimeoutMs(raw = process.env.ESIGN_TIMEOUT_MS): number {
  return readMs(raw, 3000);
}
