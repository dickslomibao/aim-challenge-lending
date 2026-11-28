import type { MigrationInterface, QueryRunner } from "typeorm";

import { defaultPassword, hashPassword } from "../access/password";

/** Password sign-in (ADR-003 R3): every user gets a hash; existing rows get the default password. */
export class AddPasswordHash1764310000000 implements MigrationInterface {
  name = "AddPasswordHash1764310000000";

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE users ADD COLUMN password_hash text`);
    const users = (await q.query(`SELECT id FROM users`)) as { id: string }[];
    for (const { id } of users) {
      // A fresh salt per user, so equal passwords never share a hash.
      await q.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
        await hashPassword(defaultPassword()),
        id,
      ]);
    }
    await q.query(`ALTER TABLE users ALTER COLUMN password_hash SET NOT NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE users DROP COLUMN password_hash`);
  }
}
