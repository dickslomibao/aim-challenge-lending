/** The signed-in staff user (GET /me). */
export type Session = {
  id: string;
  name: string;
  email: string;
  roleKey: string;
  permissions: string[];
};
