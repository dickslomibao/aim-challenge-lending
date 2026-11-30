/**
 * The test stack's own guards (browser-tests › Isolated test stack), run with Node's test runner
 * before every `pnpm test:ui`: reset-db must refuse a database not ending in `_test`, and must
 * refuse to run while 3996 or 3901 is taken. Nothing here can touch real data: the refused name
 * is a probe database that does not exist, so even a broken guard could not connect to it.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { test } from "node:test";

import { API_PORT } from "./stack.ts";

const resetDb = path.join(import.meta.dirname, "reset-db.ts");

function runReset(databaseUrl: string) {
  return spawnSync(process.execPath, ["--no-warnings", resetDb], {
    env: { ...process.env, E2E_DATABASE_URL: databaseUrl },
    encoding: "utf8",
  });
}

test("Wrong database refused: stops before resetting, naming the database", () => {
  const run = runReset("postgres://localhost:5432/whitebank_lending_guard_probe");
  assert.equal(run.status, 1);
  assert.match(run.stderr, /Refusing to reset "whitebank_lending_guard_probe"/);
  assert.doesNotMatch(run.stdout, /reset and seeded/);
});

test("Port already taken: stops with a message naming the port", async () => {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(API_PORT, resolve);
  });
  try {
    const run = runReset("postgres://localhost:5432/whitebank_lending_test");
    assert.equal(run.status, 1);
    assert.match(run.stderr, new RegExp(`Port ${API_PORT} is already in use`));
    assert.doesNotMatch(run.stdout, /reset and seeded/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
