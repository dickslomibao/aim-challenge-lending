import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  SEED,
  seedAccess,
  type RoleView,
  type UserView,
} from '@whitebank/base';
import 'dotenv/config';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

const TEST_URL = process.env.TEST_DATABASE_URL;
const { leo, paolo, rina, ben } = SEED.users;

describe('Access API (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const tokens = new Map<string, string>();
  /** Authorization header for a seeded user, signing in with the default password once per test. */
  const as = (userId: string) => ({
    Authorization: `Bearer ${tokens.get(userId)}`,
  });
  const emails: Record<string, string> = {
    [leo]: 'leo.santiago@whitebank.test',
    [paolo]: 'paolo.tan@whitebank.test',
    [rina]: 'rina.aquino@whitebank.test',
    [ben]: 'ben.ocampo@whitebank.test',
  };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    if (!TEST_URL)
      throw new Error('Set TEST_DATABASE_URL (see apps/api/.env.example).');
    // Fresh schema for the run: drop everything, then apply migrations.
    const setup = new DataSource({
      ...databaseOptions(TEST_URL),
      dropSchema: true,
      migrationsRun: true,
    });
    await setup.initialize();
    await setup.destroy();

    process.env.DATABASE_URL = TEST_URL;
    process.env.LOGIN_RATE_LIMIT = '1000'; // many sign-ins per run
    process.env.LOGIN_ACCOUNT_RATE_LIMIT = '1000';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
  });

  beforeEach(async () => {
    await db.query(
      'TRUNCATE authority_limits, user_roles, role_permissions, permissions, roles, users, tenants CASCADE',
    );
    await seedAccess(db);
    tokens.clear();
    for (const [id, email] of Object.entries(emails)) {
      const res = await http()
        .post('/auth/login')
        .send({ email, password: '12345678' });
      tokens.set(id, res.body.token);
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('sign-in and session', () => {
    it('signs in a seeded user with the default password', async () => {
      const res = await http()
        .post('/auth/login')
        .send({ email: 'leo.santiago@whitebank.test', password: '12345678' })
        .expect(200);
      expect(typeof res.body.token).toBe('string');
      expect(res.body.user).toMatchObject({ id: leo, roleKey: 'tenantAdmin' });
      expect(Date.parse(res.body.expiresAt)).toBeGreaterThan(Date.now());
    });

    it('treats a wrong password and an unknown email the same (401 invalid_credentials)', async () => {
      const wrong = await http()
        .post('/auth/login')
        .send({ email: 'leo.santiago@whitebank.test', password: 'nope' })
        .expect(401);
      const unknown = await http()
        .post('/auth/login')
        .send({ email: 'nobody@whitebank.test', password: '12345678' })
        .expect(401);
      expect(wrong.body.code).toBe('invalid_credentials');
      expect(unknown.body).toEqual(wrong.body);
    });

    it('refuses an inactive user at sign-in (401 user_inactive)', async () => {
      await db.query(`UPDATE users SET status = 'inactive' WHERE id = $1`, [
        ben,
      ]);
      const res = await http()
        .post('/auth/login')
        .send({ email: 'ben.ocampo@whitebank.test', password: '12345678' })
        .expect(401);
      expect(res.body.code).toBe('user_inactive');
    });

    it('lets an invited user sign in with the default password', async () => {
      await http()
        .post('/users')
        .set(as(leo))
        .send({
          name: 'Ana Cruz',
          email: 'ana.cruz@whitebank.test',
          roleKey: 'loanOfficer',
        })
        .expect(201);
      await http()
        .post('/auth/login')
        .send({ email: 'ana.cruz@whitebank.test', password: '12345678' })
        .expect(200);
    });

    it('never returns password hashes', async () => {
      const res = await http().get('/users').set(as(leo)).expect(200);
      expect(JSON.stringify(res.body)).not.toContain('scrypt');
    });

    it('rejects a request without a token (401 unauthenticated)', async () => {
      const res = await http().get('/me').expect(401);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({ status: 401, code: 'unauthenticated' });
    });

    it('ignores the old X-User-Id header and rejects a forged token', async () => {
      await http().get('/me').set('X-User-Id', leo).expect(401);
      await http()
        .get('/me')
        .set('Authorization', 'Bearer not.a.token')
        .expect(401);
    });

    it('rejects a signed-in user once deactivated (401 user_inactive)', async () => {
      await http()
        .patch(`/users/${paolo}/status`)
        .set(as(leo))
        .send({ status: 'inactive' })
        .expect(200);
      const res = await http().get('/me').set(as(paolo)).expect(401);
      expect(res.body.code).toBe('user_inactive');
    });

    it('returns the tenant administrator with users.manage', async () => {
      const res = await http().get('/me').set(as(leo)).expect(200);
      expect(res.body).toMatchObject({
        id: leo,
        name: 'Leo Santiago',
        roleKey: 'tenantAdmin',
      });
      expect(res.body.permissions).toContain('users.manage');
      expect(res.body.authorityLimit).toBeNull();
    });

    it("Approver's limit: GET /me returns the current authority limit", async () => {
      const benMe = await http().get('/me').set(as(ben)).expect(200);
      expect(benMe.body.permissions).toContain('application.approve');
      expect(benMe.body.authorityLimit).toBe('100000.00');
      const paoloMe = await http().get('/me').set(as(paolo)).expect(200);
      expect(paoloMe.body.authorityLimit).toBeNull();
    });

    it('answers client mistakes with their own problem code, not 500', async () => {
      const big = await http()
        .post('/auth/login')
        .set('content-type', 'application/json')
        .send(
          JSON.stringify({
            email: 'x@whitebank.test',
            password: 'x'.repeat(200_000),
          }),
        )
        .expect(413);
      expect(big.body).toMatchObject({
        code: 'payload_too_large',
        title: 'Payload Too Large',
      });

      const broken = await http()
        .post('/auth/login')
        .set('content-type', 'application/json')
        .send('{"email": "x@whitebank.test",')
        .expect(400);
      expect(broken.body).toMatchObject({
        code: 'malformed_body',
        title: 'Bad Request',
      });

      const unknown = await http().get('/no-such-route').expect(404);
      expect(unknown.body).toMatchObject({
        code: 'not_found',
        title: 'Not Found',
      });
      expect(JSON.stringify(unknown.body)).not.toContain('no-such-route');
    });

    it('keeps /health public', async () => {
      await http().get('/health').expect(200);
    });
  });

  describe('permission checks', () => {
    it('forbids the loan officer from listing users (403)', async () => {
      const res = await http().get('/users').set(as(paolo)).expect(403);
      expect(res.body.code).toBe('forbidden');
    });

    it('forbids the approver from inviting and creates nothing', async () => {
      await http()
        .post('/users')
        .set(as(rina))
        .send({
          name: 'Ana Cruz',
          email: 'ana.cruz@whitebank.test',
          roleKey: 'loanOfficer',
        })
        .expect(403);
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM users WHERE email = 'ana.cruz@whitebank.test'`,
      );
      expect(count).toBe(0);
    });

    it('lets a user manager read roles even without roles.view, and nobody else', async () => {
      await db.query(
        `DELETE FROM role_permissions WHERE role_id = $1 AND permission_key = 'roles.view'`,
        [SEED.roles.tenantAdmin],
      );
      await http().get('/roles').set(as(leo)).expect(200);
      await http().get('/roles').set(as(paolo)).expect(403);
    });

    it('lets the tenant administrator read roles and the permission catalog', async () => {
      const roles = await http().get('/roles').set(as(leo)).expect(200);
      expect(
        (roles.body as RoleView[]).find((r) => r.key === 'approver')
          ?.permissions,
      ).toContain('application.approve');
      const catalog = await http().get('/permissions').set(as(leo)).expect(200);
      expect(
        (catalog.body as { key: string }[]).map((p) => p.key).sort(),
      ).toEqual([
        'application.approve',
        'application.create',
        'application.view',
        'audit.view',
        'booking.check',
        'booking.create',
        'decisioning.view',
        'permissions.view',
        'products.view',
        'referral.review',
        'reports.view',
        'roles.manage',
        'roles.view',
        'simulators.manage',
        'terms.recommend',
        'users.manage',
        'users.view',
      ]);
      // Grouped by area in a fixed order, ending with reports and audit.
      const areas = (catalog.body as { area: string }[]).map((p) => p.area);
      expect([...new Set(areas)]).toEqual([
        'applications',
        'booking',
        'products',
        'decisioning',
        'simulators',
        'access',
        'reports',
        'audit',
      ]);
    });
  });

  describe('user rules', () => {
    it('persists an invite', async () => {
      await http()
        .post('/users')
        .set(as(leo))
        .send({
          name: 'Ana Cruz',
          email: 'ana.cruz@whitebank.test',
          roleKey: 'loanOfficer',
        })
        .expect(201);
      const res = await http().get('/users').set(as(leo)).expect(200);
      expect(res.body).toContainEqual(
        expect.objectContaining({
          name: 'Ana Cruz',
          roleKey: 'loanOfficer',
          status: 'active',
          approvalLimit: null,
        }),
      );
    });

    it('rejects a duplicate email in any letter case (409 email_taken)', async () => {
      const res = await http()
        .post('/users')
        .set(as(leo))
        .send({
          name: 'Another Rina',
          email: 'RINA.Aquino@whitebank.test',
          roleKey: 'loanOfficer',
        })
        .expect(409);
      expect(res.body.code).toBe('email_taken');
    });

    it('rejects an approver without a limit (400 validation on approvalLimit)', async () => {
      const res = await http()
        .post('/users')
        .set(as(leo))
        .send({
          name: 'New Approver',
          email: 'new.approver@whitebank.test',
          roleKey: 'approver',
        })
        .expect(400);
      expect(res.body.code).toBe('validation');
      expect(res.body.errors).toContainEqual({
        field: 'approvalLimit',
        code: 'limit_required',
      });
    });

    it('rejects a limit above ₱10,000,000', async () => {
      const res = await http()
        .patch(`/users/${ben}`)
        .set(as(leo))
        .send({ approvalLimit: '10000000.01' })
        .expect(400);
      expect(res.body.errors).toContainEqual({
        field: 'approvalLimit',
        code: 'limit_range',
      });
    });

    it('raising a limit closes the old row and lists the new value', async () => {
      const res = await http()
        .patch(`/users/${rina}`)
        .set(as(leo))
        .send({ approvalLimit: '1500000' })
        .expect(200);
      expect(res.body.approvalLimit).toBe('1500000.00');

      const rows: { max_amount: string; effective_to: Date | null }[] =
        await db.query(
          `SELECT max_amount, effective_to FROM authority_limits WHERE user_id = $1 ORDER BY effective_from`,
          [rina],
        );
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ max_amount: '1000000.00' });
      expect(rows[0].effective_to).not.toBeNull();
      expect(rows[1]).toMatchObject({
        max_amount: '1500000.00',
        effective_to: null,
      });

      const list = await http().get('/users').set(as(leo)).expect(200);
      expect(
        (list.body as UserView[]).find((u) => u.id === rina)?.approvalLimit,
      ).toBe('1500000.00');
    });

    it('moving an approver to another role closes their limit', async () => {
      const res = await http()
        .patch(`/users/${ben}`)
        .set(as(leo))
        .send({ roleKey: 'loanOfficer' })
        .expect(200);
      expect(res.body).toMatchObject({
        roleKey: 'loanOfficer',
        approvalLimit: null,
      });
    });
  });

  describe('safe deactivation', () => {
    it('blocks deactivating yourself (409 self_deactivation)', async () => {
      const res = await http()
        .patch(`/users/${leo}/status`)
        .set(as(leo))
        .send({ status: 'inactive' })
        .expect(409);
      expect(res.body.code).toBe('self_deactivation');
    });

    it('blocks moving the last administrator to a role without users.manage (409 last_admin)', async () => {
      // Leo is the only active holder of users.manage.
      const res = await http()
        .patch(`/users/${leo}`)
        .set(as(leo))
        .send({ roleKey: 'loanOfficer' })
        .expect(409);
      expect(res.body.code).toBe('last_admin');
    });

    it('allows it once another active user also holds users.manage', async () => {
      await http()
        .patch(`/users/${paolo}`)
        .set(as(leo))
        .send({ roleKey: 'tenantAdmin' })
        .expect(200);
      const res = await http()
        .patch(`/users/${leo}`)
        .set(as(paolo))
        .send({ roleKey: 'loanOfficer' })
        .expect(200);
      expect(res.body.roleKey).toBe('loanOfficer');
    });

    it('deactivates another user', async () => {
      const res = await http()
        .patch(`/users/${paolo}/status`)
        .set(as(leo))
        .send({ status: 'inactive' })
        .expect(200);
      expect(res.body.status).toBe('inactive');
      await http().get('/me').set(as(paolo)).expect(401);
    });
  });

  describe('concurrent edits', () => {
    it('serializes user writes per tenant (edits wait for the tenant lock)', async () => {
      // Hold the same advisory lock the service takes, from a separate session.
      const runner = db.createQueryRunner();
      await runner.connect();
      await runner.query('SELECT pg_advisory_lock(hashtext($1))', [
        SEED.tenant,
      ]);
      let settled = false;
      const pending = http()
        .patch(`/users/${ben}`)
        .set(as(leo))
        .send({ approvalLimit: '150000' })
        .then((res) => {
          settled = true;
          return res;
        });
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(settled).toBe(false); // blocked behind the lock
      await runner.query('SELECT pg_advisory_unlock(hashtext($1))', [
        SEED.tenant,
      ]);
      await runner.release();
      expect((await pending).status).toBe(200);
    });

    it('cannot remove the last two administrators at the same time', async () => {
      // Paolo becomes a second administrator, then each tries to remove the other at once.
      await http()
        .patch(`/users/${paolo}`)
        .set(as(leo))
        .send({ roleKey: 'tenantAdmin' })
        .expect(200);
      const [a, b] = await Promise.all([
        http()
          .patch(`/users/${paolo}/status`)
          .set(as(leo))
          .send({ status: 'inactive' }),
        http()
          .patch(`/users/${leo}`)
          .set(as(paolo))
          .send({ roleKey: 'loanOfficer' }),
      ]);
      const statuses = [a.status, b.status].sort();
      // One wins; the other is either 409 last_admin or 401/403 because its caller just lost access.
      expect(statuses[0]).toBe(200);
      expect([401, 403, 409]).toContain(statuses[1]);
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM users u
           JOIN user_roles ur ON ur.user_id = u.id
           JOIN role_permissions rp ON rp.role_id = ur.role_id AND rp.permission_key = 'users.manage'
          WHERE u.status = 'active'`,
      );
      expect(count).toBeGreaterThanOrEqual(1);
    });

    it('keeps exactly one current limit when two changes arrive at once', async () => {
      const [a, b] = await Promise.all([
        http()
          .patch(`/users/${rina}`)
          .set(as(leo))
          .send({ approvalLimit: '1200000' }),
        http()
          .patch(`/users/${rina}`)
          .set(as(leo))
          .send({ approvalLimit: '1300000' }),
      ]);
      expect([a.status, b.status]).toEqual([200, 200]);
      const [{ current }] = await db.query(
        `SELECT count(*)::int AS current FROM authority_limits WHERE user_id = $1 AND effective_to IS NULL`,
        [rina],
      );
      expect(current).toBe(1);
    });
  });
});
