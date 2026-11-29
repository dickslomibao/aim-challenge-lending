import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ModulesContainer } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import {
  APPLICANT_SEED,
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

/**
 * AGENTS.md › Audit log: every endpoint that changes data or access writes an audit event. This
 * guard lists the API's write routes from the controllers' own metadata and fails when one is
 * missing from AUDITED (or AUDITED names a route that no longer exists); then it calls every
 * route successfully and checks each wrote its event, by the right person.
 * A new write endpoint: add it here with its action and actor, and its own e2e test.
 */
const AUDITED: Record<string, { action: string; actor: string }> = {
  'POST /auth/login': { action: 'sign_in.succeeded', actor: 'Paolo Tan' },
  'POST /users': { action: 'user.invited', actor: 'Leo Santiago' },
  'PATCH /users/:id': { action: 'user.limit_changed', actor: 'Leo Santiago' },
  'PATCH /users/:id/status': {
    action: 'user.deactivated',
    actor: 'Leo Santiago',
  },
  'PATCH /simulated-services/:key': {
    action: 'simulator.mode_changed',
    actor: 'Leo Santiago',
  },
  'POST /applications': { action: 'submitted', actor: 'Paolo Tan' },
  'POST /applications/:id/info-requests': {
    action: 'info_requested',
    actor: 'Paolo Tan',
  },
  'POST /applications/:id/info-received': {
    action: 'info_received',
    actor: 'Paolo Tan',
  },
  'POST /applications/:id/recommendation': {
    action: 'recommended',
    actor: 'Paolo Tan',
  },
  'POST /applications/:id/approval': {
    action: 'approval_approved',
    actor: 'Rina Aquino',
  },
  'POST /applications/:id/signature': {
    action: 'sent_for_signature',
    actor: 'Paolo Tan',
  },
  'POST /applications/:id/booking': {
    action: 'booking_requested',
    actor: 'Marco Bautista',
  },
  'POST /applications/:id/booking/release': {
    action: 'booked',
    actor: 'Lara Gomez',
  },
};

const WRITE = new Set([
  RequestMethod.POST,
  RequestMethod.PATCH,
  RequestMethod.PUT,
  RequestMethod.DELETE,
]);
const join = (...parts: string[]) =>
  '/' +
  parts
    .flatMap((p) => p.split('/'))
    .filter(Boolean)
    .join('/');

/** "METHOD /path" for every write handler in the app's controllers. */
function writeRoutes(app: INestApplication): string[] {
  const routes = new Set<string>();
  for (const module of app.get(ModulesContainer).values())
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as
        (new (...args: never[]) => unknown) | undefined;
      if (!controller) continue;
      const base: string | string[] =
        Reflect.getMetadata(PATH_METADATA, controller) ?? '';
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = (controller.prototype as Record<string, unknown>)[name];
        if (typeof handler !== 'function' || name === 'constructor') continue;
        const method: RequestMethod | undefined = Reflect.getMetadata(
          METHOD_METADATA,
          handler,
        );
        if (method === undefined || !WRITE.has(method)) continue;
        const path: string = Reflect.getMetadata(PATH_METADATA, handler) ?? '';
        for (const b of [base].flat())
          routes.add(`${RequestMethod[method]} ${join(b, path)}`);
      }
    }
  return [...routes].sort();
}

const TEST_URL = process.env.TEST_DATABASE_URL;
const USERS = {
  paolo: 'paolo.tan@whitebank.test',
  rina: 'rina.aquino@whitebank.test',
  marco: 'marco.bautista@whitebank.test',
  lara: 'lara.gomez@whitebank.test',
  leo: 'leo.santiago@whitebank.test',
} as const;
type Who = keyof typeof USERS;
const { maria, joel } = APPLICANT_SEED;

describe('Audit coverage (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  const tokens: Partial<Record<Who, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });
  const post = (path: string, who: Who, body: object = {}) =>
    http()
      .post(path)
      .set(as(who))
      .send(body)
      .expect((res) => {
        if (res.status >= 300)
          throw new Error(`${path}: ${res.status} ${JSON.stringify(res.body)}`);
      });
  const apply = async (
    applicantId: string,
    amount: string,
    tenorMonths: number,
  ) =>
    (
      await post('/applications', 'paolo', {
        submitKey: randomUUID(),
        applicantId,
        productCode: 'PL',
        amount,
        tenorMonths,
        purpose: 'Home improvement',
        monthlyIncome: applicantId === maria.id ? '78000.00' : '60000.00',
        consents: { creditCheck: true, dataProcessing: true, terms: true },
      })
    ).body as ApplicationDetail;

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

    await seedAccess(db);
    await seedProducts(db);
    await seedDecisioning(db);
    await seedApplicants(db);
    for (const s of registry.list()) registry.setMode(s.key, 'ok');
    for (const [who, email] of Object.entries(USERS)) {
      const res = await http()
        .post('/auth/login')
        .send({ email, password: '12345678' });
      tokens[who as Who] = res.body.token;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  it('No unaudited write endpoint: every write route is in the audited map, and nothing stale', () => {
    expect(writeRoutes(app)).toEqual(Object.keys(AUDITED).sort());
  });

  it('No unaudited write endpoint: each route, called successfully, writes its event by the right person', async () => {
    // F2: Joel referred, statements, counter-offer, Rina approves (sent and signed automatically).
    const joelCase = await apply(joel.id, '200000.00', 36);
    const at = (suffix: string) => `/applications/${joelCase.id}/${suffix}`;
    await post(at('info-requests'), 'paolo', { items: ['bank_statements_3m'] });
    await post(at('info-received'), 'paolo', { items: ['bank_statements_3m'] });
    await post(at('recommendation'), 'paolo', {
      outcome: 'counter_offer',
      amount: '120000.00',
      tenorMonths: 36,
      reasonCode: 'CO_THIN_FILE_LIMIT',
      note: 'Thin file: lower amount while the credit history grows.',
    });
    await post(at('approval'), 'rina', { action: 'approve' });
    await post(at('booking'), 'marco');
    await post(at('booking/release'), 'lara');

    // Retry of a failed automatic send: Maria approved while e-signature is down.
    registry.setMode('eSignature', 'outage');
    const mariaCase = await apply(maria.id, '150000.00', 24);
    registry.setMode('eSignature', 'ok');
    await post(`/applications/${mariaCase.id}/signature`, 'paolo');

    // Configuration: invite, raise a limit, deactivate, switch a simulator.
    const invited = await post('/users', 'leo', {
      name: 'Ana Cruz',
      email: 'ana.cruz@whitebank.test',
      roleKey: 'loanOfficer',
    });
    await http()
      .patch(`/users/${SEED.users.rina}`)
      .set(as('leo'))
      .send({ approvalLimit: '900000.00' })
      .expect(200);
    await http()
      .patch(`/users/${invited.body.id}/status`)
      .set(as('leo'))
      .send({ status: 'inactive' })
      .expect(200);
    await http()
      .patch('/simulated-services/bureau')
      .set(as('leo'))
      .send({ mode: 'outage' })
      .expect(200);
    registry.setMode('bureau', 'ok');

    const rows: AuditEventView[] = [];
    let before: number | null = null;
    do {
      const res: request.Response = await http()
        .get('/audit-events')
        .query(before ? { before: String(before) } : {})
        .set(as('leo'))
        .expect(200);
      rows.push(...res.body.events);
      before = res.body.nextBefore;
    } while (before);

    const missing = Object.entries(AUDITED).filter(
      ([, { action, actor }]) =>
        !rows.some((e) => e.action === action && e.actor?.name === actor),
    );
    expect(missing).toEqual([]);
    const chain = await http()
      .get('/audit-events/verify')
      .set(as('leo'))
      .expect(200);
    expect(chain.body).toMatchObject({ intact: true, count: rows.length });
  });
});
