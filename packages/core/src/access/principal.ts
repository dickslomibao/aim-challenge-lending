/** The authenticated caller, as resolved from the request (ADR-003 R3). */
export type Principal = {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  roleKey: string;
  permissions: string[];
};

/** Injection token for whatever turns a session token into a Principal (the access module). */
export const PRINCIPAL_RESOLVER = Symbol("PRINCIPAL_RESOLVER");

export type PrincipalLookup =
  { status: "active"; principal: Principal } | { status: "inactive" } | { status: "unknown" };

export interface PrincipalResolver {
  /** Verifies a session token and loads its user (ADR-003 R3). */
  resolve(token: string): Promise<PrincipalLookup>;
}

/** Reads `Authorization: Bearer <token>`; undefined when absent or malformed. */
export function bearerToken(authorization: string | undefined): string | undefined {
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1];
}
