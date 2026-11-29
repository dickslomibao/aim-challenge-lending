/**
 * Session (ADR-003 R3): the API's session token lives in this httpOnly cookie and only the
 * backoffice server sends it, as `Authorization: Bearer`.
 */
export const SESSION_COOKIE = "wb_session";

/**
 * Accounts in the sign-in dropdown: the seeded staff (mirrors SEED in packages/base).
 * Users invited later are not listed here.
 */
export const demoAccounts = [
  { email: "leo.santiago@whitebank.test", name: "Leo Santiago", roleKey: "tenantAdmin" },
  { email: "paolo.tan@whitebank.test", name: "Paolo Tan", roleKey: "loanOfficer" },
  { email: "ben.ocampo@whitebank.test", name: "Ben Ocampo", roleKey: "approver" },
  { email: "rina.aquino@whitebank.test", name: "Rina Aquino", roleKey: "approver" },
  { email: "marco.bautista@whitebank.test", name: "Marco Bautista", roleKey: "opsMaker" },
  { email: "lara.gomez@whitebank.test", name: "Lara Gomez", roleKey: "opsChecker" },
  { email: "diane.yu@whitebank.test", name: "Diane Yu", roleKey: "complianceAuditor" },
] as const;
