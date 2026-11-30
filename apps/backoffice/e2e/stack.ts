/**
 * The browser tests' own stack (design D2): never the developer's 3000/3001 or whitebank_lending.
 * E2E_DATABASE_URL may point at another test database, but reset-db refuses any name not ending
 * in `_test`.
 */
export const API_PORT = 3996;
export const WEB_PORT = 3901;
export const API_URL = `http://localhost:${API_PORT}`;
export const WEB_URL = `http://localhost:${WEB_PORT}`;
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://localhost:5432/whitebank_lending_test";
