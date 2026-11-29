/**
 * Electronic signature (PRD LND-DOC-005): the borrower accepts and signs a document; the service
 * returns an envelope and an audit certificate. A real provider and the simulated one both
 * implement this port.
 */
/** How the signing request reaches the borrower. */
export const SIGNATURE_CHANNELS = ["email", "sms", "in_branch"] as const;
export type SignatureChannel = (typeof SIGNATURE_CHANNELS)[number];

export type SignatureRequest = {
  /** One per document to sign; a provider may use it to avoid sending the same envelope twice. */
  requestKey: string;
  signerName: string;
  documentTitle: string;
  /** SHA-256 of the exact document the borrower signs. */
  documentHash: string;
  /** Email address or mobile number for a link; null when signed in branch. */
  delivery: { channel: SignatureChannel; to: string | null };
};

export type SignatureResult = {
  envelopeId: string;
  /** ISO 8601 time the borrower signed. */
  signedAt: string;
  /** Audit certificate id issued by the provider. */
  certificate: string;
};

export interface ESignature {
  /** Signs, or rejects with CoreUnavailableError when the service is down or times out. */
  requestSignature(request: SignatureRequest): Promise<SignatureResult>;
}

/** Nest injection token for the ESignature implementation. */
export const E_SIGNATURE = "E_SIGNATURE";
