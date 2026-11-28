/**
 * Core banking product catalogue (PRD section 3, principle P2): core owns servicing parameters;
 * lending references core products by code. A real core and the simulated one both implement
 * this, so the workflow never knows which it talks to.
 */
export type CoreProduct = {
  /** e.g. "CORE-PL-01" */
  code: string;
  name: string;
};

export interface CoreProductCatalog {
  /** The core product, or null if the core has no product with this code. */
  getProduct(code: string): Promise<CoreProduct | null>;
}

/** Nest injection token for the CoreProductCatalog implementation. */
export const CORE_PRODUCT_CATALOG = "CORE_PRODUCT_CATALOG";

/** The core banking system did not answer (outage or timeout). */
export class CoreUnavailableError extends Error {
  constructor(readonly reason: "outage" | "timeout") {
    super(`Core banking is unavailable (${reason}).`);
    this.name = "CoreUnavailableError";
  }
}
