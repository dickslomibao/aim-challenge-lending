import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  APPLICANT_SEED,
  AuditService,
  CLOCK,
  SEED,
  fixedClock,
  seedAccess,
  seedApplicants,
  seedDecisioning,
  seedProducts,
  type ApplicationDetail,
  type AuditEventView,
} from '@whitebank/base';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { SimulatorRegistry } from '../src/adapters/simulator-registry';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

const TEST_URL = process.env.TEST_DATABASE_URL;
const USERS = {
  paolo: 'paolo.tan@whitebank.test',
  ben: 'ben.ocampo@whitebank.test',
  rina: 'rina.aquino@whitebank.test',
  marco: 'marco.bautista@whitebank.test',
  lara: 'lara.gomez@whitebank.test',
  leo: 'leo.santiago@whitebank.test',
  diane: 'diane.yu@whitebank.test',
} as const;
type Who = keyof typeof USERS;
const { maria, joel } = APPLICANT_SEED;

describe('Audit log (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  const tokens: Partial<Record<Who, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });
  const signIn = (email: string, password = '12345678') =>
    http().post('/auth/login').send({ email, password });

  const apply = async (
    applicantId: string,
    amount: string,
    tenorMonths: number,
  ) =>
    (
      await http()
        .post('/applications')
        .set(as('paolo'))
        .send({
          submitKey: randomUUID(),
          applicantId,
          productCode: 'PL',
          amount,
          tenorMonths,
          purpose: 'Home improvement',
          monthlyIncome: applicantId === maria.id ? '78000.00' : '60000.00',
          consents: { creditCheck: true, dataProcessing: true, terms: true },
        })
        .expect(201)
    ).body as ApplicationDetail;

  const events = async (
    query: Record<string, string> = {},
    who: Who = 'diane',
  ) =>
    (await http().get('/audit-events').query(query).set(as(who)).expect(200))
      .body as {
      events: AuditEventView[];
      page: number;
      pageSize: number;
      total: number;
    };

  /** Refused sign-ins are written in the background: wait until the event is there. */
  const refusals = async (expected: number) => {
    for (let i = 0; i < 40; i++) {
      const [{ count }] = await db.query<{ count: number }[]>(
        `SELECT count(*)::int AS count FROM audit_events WHERE action = 'sign_in.refused'`,
      );
      if (count >= expected) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`expected ${expected} refused sign-in event(s)`);
  };

  beforeAll(async () => {
    if (!TEST_URL)
      throw new Error('Set TEST_DATABASE_URL (see apps/api/.env.example).');
    const setup = new DataSource({
      ...databaseOptions(TEST_URL),
      dropSchema: true,
      migrationsRun: true,
    });
    await setup.initialize();
    await setup.destroy();

    process.env.DATABASE_URL = TEST_URL;
    process.env.LOGIN_RATE_LIMIT = '1000';
    process.env.LOGIN_ACCOUNT_RATE_LIMIT = '1000';
    process.env.DECISION_SERVICE_TIMEOUT_MS = '200';
    process.env.ESIGN_TIMEOUT_MS = '200';
    process.env.CORE_TIMEOUT_MS = '200';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CLOCK)
      .useValue(fixedClock('2026-11-28'))
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    registry = app.get(SimulatorRegistry);
  });

  beforeEach(async () => {
    await db.query(
      'TRUNCATE audit_events, application_events, decisions, applications, applicants, product_rates, product_versions, products, authority_limits, user_roles, role_permissions, permissions, roles, users, tenants CASCADE',
    );
    await seedAccess(db);
    await seedProducts(db);
    await seedDecisioning(db);
    await seedApplicants(db);
    for (const s of registry.list()) registry.setMode(s.key, 'ok');
    for (const [who, email] of Object.entries(USERS)) {
      const res = await signIn(email);
      tokens[who as Who] = res.body.token;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('what is recorded', () => {
    it('F1 steps in the audit log: newest first, by each person or the system, naming the case', async () => {
      const a = await apply(maria.id, '150000.00', 24);
      await http()
        .post(`/applications/${a.id}/booking`)
        .set(as('marco'))
        .send({})
        .expect(200);
      await http()
        .post(`/applications/${a.id}/booking/release`)
        .set(as('lara'))
        .expect(200);

      const { events: log } = await events({ category: 'application' });
      expect(log.map((e) => [e.action, e.actor?.name ?? 'system'])).toEqual([
        ['booked', 'Lara Gomez'],
        ['booking_requested', 'Marco Bautista'],
        ['signed', 'system'],
        ['sent_for_signature', 'system'],
        ['decided', 'system'],
        ['submitted', 'Paolo Tan'],
      ]);
      for (const e of log)
        expect(e.entity).toEqual({
          type: 'application',
          id: a.id,
          label: a.reference,
        });
      // The case history and the audit log hold the same steps.
      expect(
        (await http().get(`/applications/${a.id}`).set(as('paolo'))).body
          .history,
      ).toHaveLength(log.length);
    });

    it('A refused action leaves no event: Ben above his limit writes nothing', async () => {
      const a = await apply(joel.id, '200000.00', 36);
      await http()
        .post(`/applications/${a.id}/recommendation`)
        .set(as('paolo'))
        .send({
          outcome: 'counter_offer',
          amount: '120000.00',
          tenorMonths: 36,
          reasonCode: 'CO_THIN_FILE_LIMIT',
          note: 'Thin file: lower amount while the credit history grows.',
        })
        .expect(200);
      const before = (await events({ category: 'application' })).events.length;
      const refused = await http()
        .post(`/applications/${a.id}/approval`)
        .set(as('ben'))
        .send({ action: 'approve' })
        .expect(403);
      expect(refused.body.code).toBe('authority_exceeded');
      expect((await events({ category: 'application' })).events).toHaveLength(
        before,
      );
    });

    it('Limit change with before and after: Leo raises Ben from ₱100,000 to ₱150,000', async () => {
      await http()
        .patch(`/users/${SEED.users.ben}`)
        .set(as('leo'))
        .send({ approvalLimit: '150000.00' })
        .expect(200);
      const [latest] = (await events({ category: 'user' })).events;
      expect(latest).toMatchObject({
        actor: { name: 'Leo Santiago' },
        category: 'user',
        action: 'user.limit_changed',
        entity: { type: 'user', id: SEED.users.ben, label: 'Ben Ocampo' },
        detail: {
          before: { limit: '100000.00' },
          after: { limit: '150000.00' },
        },
      });
    });

    it('records an invite and a deactivation, and nothing for a change that changes nothing', async () => {
      const invited = await http()
        .post('/users')
        .set(as('leo'))
        .send({
          name: 'Ana Cruz',
          email: 'ana.cruz@whitebank.test',
          roleKey: 'loanOfficer',
        })
        .expect(201);
      await http()
        .patch(`/users/${invited.body.id}/status`)
        .set(as('leo'))
        .send({ status: 'inactive' })
        .expect(200);
      const count = (await events({ category: 'user' })).events.length;
      await http()
        .patch(`/users/${invited.body.id}`)
        .set(as('leo'))
        .send({ name: 'Ana Cruz' })
        .expect(200);
      const { events: log } = await events({ category: 'user' });
      expect(log).toHaveLength(count);
      expect(log.map((e) => e.action)).toEqual([
        'user.deactivated',
        'user.invited',
      ]);
      expect(log[0].detail).toEqual({
        before: { status: 'active' },
        after: { status: 'inactive' },
      });
      expect(log[1].detail).toEqual({
        after: {
          name: 'Ana Cruz',
          email: 'ana.cruz@whitebank.test',
          role: 'loanOfficer',
          limit: null,
        },
      });
    });

    it('Simulator switch: Leo sets the bureau from ok to outage', async () => {
      await http()
        .patch('/simulated-services/bureau')
        .set(as('leo'))
        .send({ mode: 'outage' })
        .expect(200);
      const [latest] = (await events({ category: 'simulator' })).events;
      expect(latest).toMatchObject({
        actor: { name: 'Leo Santiago' },
        action: 'simulator.mode_changed',
        entity: { type: 'simulated_service', id: 'bureau' },
        detail: { before: { mode: 'ok' }, after: { mode: 'outage' } },
      });
    });

    it('Sign-ins: a refused then a successful sign-in for Paolo; nothing for an unknown email', async () => {
      await db.query(
        `ALTER TABLE audit_events DISABLE TRIGGER audit_events_append_only`,
      );
      await db.query(`TRUNCATE audit_events`);
      await db.query(
        `ALTER TABLE audit_events ENABLE TRIGGER audit_events_append_only`,
      );
      await signIn(USERS.paolo, 'wrong-password').expect(401);
      await refusals(1);
      await signIn('nobody@whitebank.test', 'wrong-password').expect(401);
      await signIn(USERS.paolo).expect(200);
      const { events: log } = await events({ category: 'sign_in' }, 'leo');
      expect(log.map((e) => [e.action, e.actor?.name, e.detail])).toEqual([
        ['sign_in.succeeded', 'Paolo Tan', {}],
        ['sign_in.refused', 'Paolo Tan', { reason: 'wrong_password' }],
      ]);
    });

    it('answers the same 401 when the refused sign-in cannot be audited (no wait, no 500)', async () => {
      const audit = app.get(AuditService);
      const spy = jest
        .spyOn(audit, 'recordAlone')
        .mockRejectedValueOnce(new Error('audit store down'));
      const res = await signIn(USERS.paolo, 'wrong-password').expect(401);
      expect(res.body.code).toBe('invalid_credentials');
      expect(spy).toHaveBeenCalledTimes(1);
      spy.mockRestore();
    });

    it('records a refused sign-in for a deactivated account', async () => {
      await http()
        .patch(`/users/${SEED.users.paolo}/status`)
        .set(as('leo'))
        .send({ status: 'inactive' })
        .expect(200);
      expect((await signIn(USERS.paolo).expect(401)).body.code).toBe(
        'user_inactive',
      );
      await refusals(1);
      const [latest] = (await events({ category: 'sign_in' })).events;
      expect(latest).toMatchObject({
        action: 'sign_in.refused',
        detail: { reason: 'inactive' },
      });
    });
  });

  describe('every audited action', () => {
    const recommend = async () => {
      const a = await apply(joel.id, '200000.00', 36);
      await http()
        .post(`/applications/${a.id}/recommendation`)
        .set(as('paolo'))
        .send({
          outcome: 'counter_offer',
          amount: '120000.00',
          tenorMonths: 36,
          reasonCode: 'CO_THIN_FILE_LIMIT',
          note: 'Thin file: lower amount while the credit history grows.',
        })
        .expect(200);
      return a;
    };
    const latest = async (action: string) =>
      (await events({ q: action })).events.find((e) => e.action === action);

    it('records email and role changes and a reactivation, with before and after', async () => {
      const ana = (
        await http()
          .post('/users')
          .set(as('leo'))
          .send({
            name: 'Ana Cruz',
            email: 'ana.cruz@whitebank.test',
            roleKey: 'loanOfficer',
          })
          .expect(201)
      ).body as { id: string };
      await http()
        .patch(`/users/${ana.id}`)
        .set(as('leo'))
        .send({ email: 'ana.c@whitebank.test', roleKey: 'opsMaker' })
        .expect(200);
      await http()
        .patch(`/users/${ana.id}/status`)
        .set(as('leo'))
        .send({ status: 'inactive' })
        .expect(200);
      await http()
        .patch(`/users/${ana.id}/status`)
        .set(as('leo'))
        .send({ status: 'active' })
        .expect(200);

      expect(await latest('user.email_changed')).toMatchObject({
        actor: { name: 'Leo Santiago' },
        entity: { id: ana.id, label: 'Ana Cruz' },
        detail: {
          before: { email: 'ana.cruz@whitebank.test' },
          after: { email: 'ana.c@whitebank.test' },
        },
      });
      expect(await latest('user.role_changed')).toMatchObject({
        detail: {
          before: { role: 'loanOfficer' },
          after: { role: 'opsMaker' },
        },
      });
      expect(await latest('user.reactivated')).toMatchObject({
        actor: { name: 'Leo Santiago' },
        detail: { before: { status: 'inactive' }, after: { status: 'active' } },
      });
    });

    it('records a failed automatic e-signature send and a failed booking', async () => {
      registry.setMode('eSignature', 'outage');
      const unsent = await apply(maria.id, '150000.00', 24);
      registry.setMode('eSignature', 'ok');
      expect(unsent.status).toBe('approved');
      expect(await latest('signature_failed')).toMatchObject({
        actor: null,
        entity: { id: unsent.id, label: unsent.reference },
        detail: { reason: 'outage', automatic: true },
      });

      const signed = await apply(maria.id, '150000.00', 24);
      await http()
        .post(`/applications/${signed.id}/booking`)
        .set(as('marco'))
        .send({})
        .expect(200);
      registry.setMode('coreBooking', 'outage');
      await http()
        .post(`/applications/${signed.id}/booking/release`)
        .set(as('lara'))
        .expect(503);
      registry.setMode('coreBooking', 'ok');
      expect(await latest('booking_failed')).toMatchObject({
        actor: { name: 'Lara Gomez' },
        entity: { id: signed.id, label: signed.reference },
        detail: { reason: 'outage', step: 'account' },
      });
    });

    it("records the approver's decline and return, with the reason", async () => {
      const declined = await recommend();
      await http()
        .post(`/applications/${declined.id}/approval`)
        .set(as('rina'))
        .send({ action: 'decline', note: 'Income not verified.' })
        .expect(200);
      const returned = await recommend();
      await http()
        .post(`/applications/${returned.id}/approval`)
        .set(as('rina'))
        .send({ action: 'return', note: 'Add the payslips.' })
        .expect(200);

      expect(await latest('approval_declined')).toMatchObject({
        actor: { name: 'Rina Aquino' },
        entity: { id: declined.id },
        detail: { round: 1, note: 'Income not verified.' },
      });
      expect(await latest('approval_returned')).toMatchObject({
        actor: { name: 'Rina Aquino' },
        entity: { id: returned.id },
        detail: { round: 1, note: 'Add the payslips.' },
      });
    });
  });

  describe('integrity', () => {
    it('Changing an event is refused by the database', async () => {
      await expect(
        db.query(`UPDATE audit_events SET action = 'x'`),
      ).rejects.toThrow(/append-only/);
      await expect(db.query(`DELETE FROM audit_events`)).rejects.toThrow(
        /append-only/,
      );
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM audit_events`,
      );
      expect(count).toBeGreaterThan(0);
    });

    it('Chain verified: intact, covering every event', async () => {
      await apply(maria.id, '150000.00', 24);
      await http()
        .patch(`/users/${SEED.users.ben}`)
        .set(as('leo'))
        .send({ approvalLimit: '150000.00' })
        .expect(200);
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM audit_events`,
      );
      const res = await http()
        .get('/audit-events/verify')
        .set(as('diane'))
        .expect(200);
      expect(res.body).toEqual({ intact: true, count, brokenAt: null });
    });

    it('Tampering detected: an event altered outside the app is named by its sequence number', async () => {
      await http()
        .patch(`/users/${SEED.users.ben}`)
        .set(as('leo'))
        .send({ approvalLimit: '150000.00' })
        .expect(200);
      const [{ seq }] = await db.query(
        `SELECT seq FROM audit_events WHERE action = 'user.limit_changed'`,
      );
      // Someone with database access bypasses the rule and lowers the recorded limit.
      await db.query(
        `ALTER TABLE audit_events DISABLE TRIGGER audit_events_append_only`,
      );
      await db.query(
        `UPDATE audit_events SET detail = jsonb_set(detail, '{after,limit}', '"999999.00"') WHERE seq = $1`,
        [seq],
      );
      await db.query(
        `ALTER TABLE audit_events ENABLE TRIGGER audit_events_append_only`,
      );
      const res = await http()
        .get('/audit-events/verify')
        .set(as('diane'))
        .expect(200);
      expect(res.body).toMatchObject({ intact: false, brokenAt: Number(seq) });
    });
  });

  describe('searching', () => {
    it('Filter and search: category user and "Ben" returns only changes naming Ben, newest first', async () => {
      await http()
        .patch(`/users/${SEED.users.ben}`)
        .set(as('leo'))
        .send({ approvalLimit: '150000.00' })
        .expect(200);
      await http()
        .patch(`/users/${SEED.users.rina}`)
        .set(as('leo'))
        .send({ approvalLimit: '900000.00' })
        .expect(200);
      await http()
        .patch(`/users/${SEED.users.ben}`)
        .set(as('leo'))
        .send({ name: 'Ben Ocampo Jr.' })
        .expect(200);
      const { events: log } = await events({ category: 'user', q: 'ben' });
      expect(log.map((e) => e.action)).toEqual([
        'user.renamed',
        'user.limit_changed',
      ]);
      expect(log.every((e) => e.entity.id === SEED.users.ben)).toBe(true);
    });

    it('Paging: pages 1 and 2 of 60 events hold 50 and 10, none twice, each with total 60', async () => {
      const audit = app.get(AuditService);
      for (let i = 0; i < 60; i++)
        await audit.recordAlone({
          tenantId: SEED.tenant,
          actorId: SEED.users.leo,
          category: 'user',
          action: 'user.renamed',
          entity: { type: 'user', id: SEED.users.ben, label: `Paging ${i}` },
          detail: {},
        });
      const first = await events({ q: 'Paging' });
      expect(first).toMatchObject({ page: 1, pageSize: 50, total: 60 });
      expect(first.events).toHaveLength(50);
      const second = await events({ q: 'Paging', page: '2', pageSize: '50' });
      expect(second).toMatchObject({ page: 2, total: 60 });
      expect(second.events).toHaveLength(10);
      // Smaller pages: 20 per page makes page 3 the last 20.
      const third = await events({ q: 'Paging', page: '3', pageSize: '20' });
      expect(third.events).toHaveLength(20);
      const seqs = [...first.events, ...second.events].map((e) => e.seq);
      expect(new Set(seqs).size).toBe(60);
    });

    it('Invalid paging: page 0 is page_invalid, 25 per page is page_size_invalid', async () => {
      const zero = await http()
        .get('/audit-events')
        .query({ page: '0' })
        .set(as('diane'))
        .expect(400);
      expect(zero.body.errors).toEqual([
        { field: 'page', code: 'page_invalid' },
      ]);
      const size = await http()
        .get('/audit-events')
        .query({ pageSize: '25' })
        .set(as('diane'))
        .expect(400);
      expect(size.body.errors).toEqual([
        { field: 'pageSize', code: 'page_size_invalid' },
      ]);
    });

    it('filters by date in Manila time', async () => {
      await http()
        .patch(`/users/${SEED.users.ben}`)
        .set(as('leo'))
        .send({ approvalLimit: '150000.00' })
        .expect(200);
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
      }).format(new Date());
      expect(
        (await events({ category: 'user', from: today, to: today })).events
          .length,
      ).toBeGreaterThan(0);
      expect(
        (await events({ category: 'user', to: '2020-01-01' })).events,
      ).toHaveLength(0);
    });

    it('rejects invalid filters with field codes', async () => {
      const res = await http()
        .get('/audit-events')
        .query({
          category: 'nope',
          from: '2026-13-40',
          to: '2026-02-30',
          page: 'abc',
        })
        .set(as('diane'))
        .expect(400);
      expect(res.body.code).toBe('validation');
      expect(res.body.errors).toEqual([
        { field: 'category', code: 'category_invalid' },
        { field: 'from', code: 'date_invalid' },
        // A day that does not exist is a field error too, never a 500 from the database.
        { field: 'to', code: 'date_invalid' },
        { field: 'page', code: 'page_invalid' },
      ]);
    });

    it('Refused caller: Paolo without audit.view gets 403 on both endpoints', async () => {
      expect(
        (await http().get('/audit-events').set(as('paolo')).expect(403)).body
          .code,
      ).toBe('forbidden');
      await http().get('/audit-events/verify').set(as('paolo')).expect(403);
    });
  });

  describe('access', () => {
    it('Who can read the log: Diane and Leo 200, Paolo 403; Diane cannot change users', async () => {
      await http().get('/audit-events').set(as('diane')).expect(200);
      await http().get('/audit-events').set(as('leo')).expect(200);
      await http().get('/audit-events').set(as('paolo')).expect(403);
      await http()
        .post('/users')
        .set(as('diane'))
        .send({
          name: 'X Y',
          email: 'x.y@whitebank.test',
          roleKey: 'loanOfficer',
        })
        .expect(403);
      const me = await http().get('/me').set(as('diane')).expect(200);
      const permissions = (me.body as { permissions: string[] }).permissions;
      expect(permissions).toContain('audit.view');
      expect(permissions.every((p) => p.endsWith('.view'))).toBe(true);
    });
  });
});
