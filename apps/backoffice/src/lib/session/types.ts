/** The signed-in staff user (GET /me). */
export type Session = {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  permissions: string[];
  /** Current authority limit as a decimal string; null when the user has none. */
  authorityLimit: string | null;
};
