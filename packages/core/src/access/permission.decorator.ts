import { SetMetadata } from "@nestjs/common";

export const PERMISSION_KEY = "whitebank:permission";

/**
 * Declares the permission key(s) an endpoint needs (ADR-003 R4). With several keys the caller
 * needs any one of them. Checked by PermissionsGuard; never compare role names in code.
 */
export const RequirePermission = (...permissions: [string, ...string[]]) =>
  SetMetadata(PERMISSION_KEY, permissions);
