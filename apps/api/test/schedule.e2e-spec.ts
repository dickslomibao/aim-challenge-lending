import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  APPLICANT_SEED,
  CLOCK,
  fixedClock,
  seedAccess,
  seedApplicants,
  seedDecisioning,
  seedProducts,
  type ApplicationDetail,
} from '@whitebank/base';
import type { Instalment } from '@whitebank/contracts';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { addMonths } from '../src/adapters/repayment-schedule';
import { SimulatedCoreBooking } from '../src/adapters/simulated-core-booking';
import { SimulatedCoreRestore } from '../src/adapters/simulated-core-restore';
import { SimulatorRegistry } from '../src/adapters/simulator-registry';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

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

type ScheduleBody = {
  accountNumber: string;
  readAt: string;
  instalments: Instalment[];
  totals: { payment: string; principal: string; interest: string };
  reconciled: boolean;
};

describe('Repayment schedule (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  let core: SimulatedCoreBooking;
  const tokens: Partial<Record<Who, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });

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
  const requestBooking = (id: string) =>
    http()
      .post(`/applications/${id}/booking`)
      .set(as('marco'))
      .send({})
      .expect(200);
  const release = (id: string) =>
    http().post(`/applications/${id}/booking/release`).set(as('lara'));
  const schedule = (id: string, who: Who = 'paolo') =>
    http().get(`/applications/${id}/schedule`).set(as(who));
  /** Maria auto-approved and signed, then booked by Marco and Lara. */
  const mariaBooked = async () => {
    const a = await apply(maria.id, '150000.00', 24);
    await requestBooking(a.id);
    await release(a.id).expect(200);
    return a;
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
    core = app.get(SimulatedCoreBooking);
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
    core.accounts.clear();
    core.disbursements.clear();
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

  it('F1 schedule: 24 × ₱8,050.00, due 28 Dec 2026 to 28 Nov 2028, reconciled', async () => {
    const a = await mariaBooked();
    const body = (await schedule(a.id).expect(200)).body as ScheduleBody;
    expect(body.accountNumber).toBe('LN-00000001');
    expect(body.instalments).toHaveLength(24);
    expect(body.instalments[0]).toEqual({
      number: 1,
      dueDate: '2026-12-28',
      payment: '8050.00',
      principal: '6250.00',
      interest: '1800.00',
      balance: '143750.00',
    });
    expect(body.instalments[23]).toMatchObject({
      dueDate: '2028-11-28',
      balance: '0.00',
    });
    expect(body.totals).toEqual({
      payment: '193200.00',
      principal: '150000.00',
      interest: '43200.00',
    });
    expect(body.reconciled).toBe(true);
  });

  it('F2 rounding in the last instalment: Joel booked at ₱120,000 / 36, instalment 36 is ₱3,333.45 + ₱1,919.88', async () => {
    const a = await apply(joel.id, '200000.00', 36);
    const at = (s: string) => `/applications/${a.id}/${s}`;
    await http()
      .post(at('recommendation'))
      .set(as('paolo'))
      .send({
        outcome: 'counter_offer',
        amount: '120000.00',
        tenorMonths: 36,
        reasonCode: 'CO_THIN_FILE_LIMIT',
        note: 'Thin file: lower amount while the credit history grows.',
      })
      .expect(200);
    await http()
      .post(at('approval'))
      .set(as('rina'))
      .send({ action: 'approve' })
      .expect(200);
    await requestBooking(a.id);
    await release(a.id).expect(200);
    const body = (await schedule(a.id).expect(200)).body as ScheduleBody;
    expect(body.instalments).toHaveLength(36);
    expect(body.instalments.every((i) => i.payment === '5253.33')).toBe(true);
    expect(body.instalments[34]).toMatchObject({
      principal: '3333.33',
      interest: '1920.00',
    });
    expect(body.instalments[35]).toMatchObject({
      principal: '3333.45',
      interest: '1919.88',
      balance: '0.00',
    });
    expect(body.totals).toEqual({
      payment: '189119.88',
      principal: '120000.00',
      interest: '69119.88',
    });
    expect(body.reconciled).toBe(true);
  });

  it('Before and after booking: 409 not_booked, then 24 instalments', async () => {
    const a = await apply(maria.id, '150000.00', 24);
    expect((await schedule(a.id).expect(409)).body.code).toBe('not_booked');
    await requestBooking(a.id);
    expect((await schedule(a.id).expect(409)).body.code).toBe('not_booked');
    await release(a.id).expect(200);
    expect(
      ((await schedule(a.id).expect(200)).body as ScheduleBody).instalments,
    ).toHaveLength(24);
  });

  it('Core unavailable: 503 core_unavailable, then the same 24 instalments once core is back', async () => {
    const a = await mariaBooked();
    registry.setMode('coreBooking', 'outage');
    expect((await schedule(a.id).expect(503)).body.code).toBe(
      'core_unavailable',
    );
    registry.setMode('coreBooking', 'timeout');
    expect((await schedule(a.id).expect(503)).body.code).toBe(
      'core_unavailable',
    );
    registry.setMode('coreBooking', 'ok');
    expect(
      ((await schedule(a.id).expect(200)).body as ScheduleBody).instalments,
    ).toHaveLength(24);
  });

  it('Core timeout then retry: one schedule of 24, due from the first booking day', async () => {
    const a = await apply(maria.id, '150000.00', 24);
    await requestBooking(a.id);
    registry.setMode('coreBooking', 'timeout');
    await release(a.id).expect(503);
    // A failed booking whose account core already opened is not booked yet.
    registry.setMode('coreBooking', 'ok');
    expect((await schedule(a.id).expect(409)).body.code).toBe('not_booked');
    await release(a.id).expect(200);
    const body = (await schedule(a.id).expect(200)).body as ScheduleBody;
    expect(core.accounts.size).toBe(1);
    expect(body.instalments).toHaveLength(24);
    expect(body.instalments[0].dueDate).toBe('2026-12-28');
  });

  it('A schedule that does not add up is flagged: shown as core sent it, not reconciled', async () => {
    const a = await mariaBooked();
    const real = (await core.getSchedule('LN-00000001'))!;
    const spy = jest
      .spyOn(core, 'getSchedule')
      .mockResolvedValueOnce(
        real.map((i, n) =>
          n === 0 ? { ...i, principal: '6000.00', interest: '2050.00' } : i,
        ),
      );
    const body = (await schedule(a.id).expect(200)).body as ScheduleBody;
    expect(body.instalments[0]).toMatchObject({
      principal: '6000.00',
      interest: '2050.00',
    });
    expect(body.totals.interest).toBe('43450.00');
    expect(body.reconciled).toBe(false);
    spy.mockRestore();
  });

  it('After an API restart the simulated core still knows loans booked earlier, under the same account', async () => {
    const a = await mariaBooked();
    // A restart empties the simulator's memory; start-up reloads the accounts booked in it.
    core.accounts.clear();
    expect((await schedule(a.id).expect(503)).body.code).toBe(
      'core_unavailable',
    );
    await app.get(SimulatedCoreRestore).onApplicationBootstrap();
    const body = (await schedule(a.id).expect(200)).body as ScheduleBody;
    expect(body.accountNumber).toBe('LN-00000001');
    expect(body.instalments).toHaveLength(24);
    // Due dates count from the day the loan was booked (the database's booking time, in Manila).
    const bookedDay = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
    }).format(new Date());
    expect(body.instalments[0].dueDate).toBe(addMonths(bookedDay, 1));
    expect(body.reconciled).toBe(true);
    // The next loan gets a new account number, never a restored one.
    const b = await mariaBooked();
    expect(
      ((await schedule(b.id).expect(200)).body as ScheduleBody).accountNumber,
    ).toBe('LN-00000002');
  });

  it('treats a malformed answer from core as core being unavailable (503, never a 500)', async () => {
    const a = await mariaBooked();
    const real = (await core.getSchedule('LN-00000001'))!;
    const spy = jest
      .spyOn(core, 'getSchedule')
      .mockResolvedValueOnce(
        real.map((i, n) => (n === 0 ? { ...i, payment: 'eight thousand' } : i)),
      );
    expect((await schedule(a.id).expect(503)).body.code).toBe(
      'core_unavailable',
    );
    spy.mockRestore();
    expect(
      ((await schedule(a.id).expect(200)).body as ScheduleBody).reconciled,
    ).toBe(true);
  });

  it('refuses callers without application.view (403) and unknown applications (404)', async () => {
    const a = await mariaBooked();
    expect((await schedule(a.id, 'leo').expect(403)).body.code).toBe(
      'forbidden',
    );
    await schedule(randomUUID()).expect(404);
    await schedule('nope').expect(404);
  });
});
