/**
 * Runs before `playwright test` (pnpm test:ui): empties the browser tests' database and seeds it,
 * so the API they start boots on known data. Never touches a database whose name does not end in
 * `_test`, so the developer's `whitebank_lending` is safe even when the URL is wrong.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { API_PORT, E2E_DATABASE_URL, WEB_PORT } from "./stack.ts";

const root = path.resolve(import.meta.dirname, "../../..");
const apiDir = path.join(root, "apps/api");

function fail(message: string): never {
  console.error(`\n[test:ui] ${message}\n`);
  process.exit(1);
}

const database = new URL(E2E_DATABASE_URL).pathname.replace(/^\//, "");
if (!database.endsWith("_test")) {
  fail(`Refusing to reset "${database}": the browser tests only reset a database ending in _test.`);
}

// Never test (or reset under) a server someone else started on our ports.
async function portInUse(port: number): Promise<boolean> {
  const { createConnection } = await import("node:net");
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: "localhost" });
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    socket.once("error", () => resolve(false));
  });
}
for (const port of [API_PORT, WEB_PORT]) {
  if (await portInUse(port)) {
    fail(
      `Port ${port} is already in use. Stop whatever listens there; the browser tests start their own servers.`,
    );
  }
}

for (const built of ["apps/api/dist/main.js", "packages/base/dist/index.js"]) {
  if (!existsSync(path.join(root, built))) {
    fail(`${built} is missing. Run \`pnpm build\` (or keep \`pnpm dev\` running) first.`);
  }
}

// pg is the API's dependency; borrow it rather than adding a second copy to the backoffice.
type PgClient = {
  connect(): Promise<void>;
  query(sql: string): Promise<unknown>;
  end(): Promise<void>;
};
const { Client } = createRequire(path.join(apiDir, "package.json"))("pg") as {
  Client: new (options: { connectionString: string }) => PgClient;
};

const client = new Client({ connectionString: E2E_DATABASE_URL });
try {
  await client.connect();
} catch (error) {
  fail(
    `Cannot connect to ${database}: ${(error as Error).message}. Create it with \`createdb ${database}\`.`,
  );
}
await client.query("DROP SCHEMA public CASCADE");
await client.query("CREATE SCHEMA public");
await client.end();

// Migrations and the idempotent seed, exactly as `pnpm db:setup`, against the test database only.
execFileSync("pnpm", ["db:setup"], {
  cwd: apiDir,
  stdio: ["ignore", "ignore", "inherit"],
  env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
});
console.log(`[test:ui] ${database} reset and seeded.`);
