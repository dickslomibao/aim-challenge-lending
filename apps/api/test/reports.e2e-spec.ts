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
  type OriginationFunnel,
  type StalledCase,
} from '@whitebank/base';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { SimulatedCoreBooking } from '../src/adapters/simulated-core-booking';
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
const { maria, joel, rosa } = APPLICANT_SEED;
/** The calendar day n days before a YYYY-MM-DD day. */
const daysBefore = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
};
/** Applications are stamped with the real time; count on today's Manila day. */
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    new Date(),
  );

describe('Origination funnel (e2e)', () => {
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
    income: string,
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
          monthlyIncome: income,
          consents: { creditCheck: true, dataProcessing: true, terms: true },
        })
        .expect(201)
    ).body as ApplicationDetail;
  const funnel = (query: Record<string, string>, who: Who = 'rina') =>
    http().get('/reports/origination-funnel').query(query).set(as(who));
  const day = () => ({ from: today(), to: today() });
  const cases = (query: Record<string, string>, who: Who = 'rina') =>
    http().get('/reports/origination-funnel/cases').query(query).set(as(who));

  /** F1 booked, F2 approved at ₱120,000 and signed, Rosa declined. Joel referred only when asked. */
  const f1f2 = async ({ approveJoel = true, bookMaria = true } = {}) => {
    const m = await apply(maria.id, '150000.00', 24, '78000.00');
    if (bookMaria) {
      await http()
        .post(`/applications/${m.id}/booking`)
        .set(as('marco'))
        .send({})
        .expect(200);
      await http()
        .post(`/applications/${m.id}/booking/release`)
        .set(as('lara'))
        .expect(200);
    }
    const j = await apply(joel.id, '200000.00', 36, '60000.00');
    if (approveJoel) {
      await http()
        .post(`/applications/${j.id}/recommendation`)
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
        .post(`/applications/${j.id}/approval`)
        .set(as('rina'))
        .send({ action: 'approve' })
        .expect(200);
    }
    const r = await apply(rosa.id, '50000.00', 12, '40000.00');
    return { m, j, r };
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

  it('F1 and F2 in the funnel: 3 submitted, 2 approved (66.7%), 1 booked (50%, ₱150,000.00), 1 declined', async () => {
    await f1f2();
    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body).toMatchObject({
      submitted: 3,
      approved: 2,
      booked: 1,
      declined: 1,
      inReview: 0,
      approvalRate: 66.7,
      bookingRate: 50,
      bookedValue: '150000.00',
    });
  });

  it('Still in review: a referred case is submitted and in review, not approved or declined', async () => {
    await f1f2({ approveJoel: false });
    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body).toMatchObject({
      submitted: 3,
      approved: 1,
      declined: 1,
      inReview: 1,
    });
  });

  it('Personal loan row: 3 submitted, 2 approved, 66.7%, 1 booked, ₱150,000.00', async () => {
    await f1f2();
    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body.products).toEqual([
      {
        code: 'PL',
        name: 'Personal loan',
        submitted: 3,
        approved: 2,
        approvalRate: 66.7,
        booked: 1,
        bookedValue: '150000.00',
      },
    ]);
  });

  it('Outside the period: an application submitted on 1 October is not counted in November', async () => {
    const { r } = await f1f2();
    await db.query(
      `UPDATE applications SET created_at = '2026-10-01T03:00:00Z' WHERE id = $1`,
      [r.id],
    );
    const november = (
      await funnel({ from: '2026-11-01', to: today() }).expect(200)
    ).body as OriginationFunnel;
    expect(november).toMatchObject({ submitted: 2, declined: 0 });
    const october = (
      await funnel({ from: '2026-10-01', to: '2026-10-31' }).expect(200)
    ).body as OriginationFunnel;
    expect(october).toMatchObject({ submitted: 1, declined: 1 });
  });

  it('defaults to the last 30 days ending today (the bank clock)', async () => {
    const body = (await funnel({}).expect(200)).body as OriginationFunnel;
    expect(body).toMatchObject({
      from: '2026-10-30',
      to: '2026-11-28',
      submitted: 0,
      approvalRate: null,
      bookingRate: null,
      bookedValue: '0.00',
      products: [],
    });
  });

  it("never counts another bank's applications", async () => {
    const { r } = await f1f2();
    const other = randomUUID();
    await db.query(`INSERT INTO tenants (id, name) VALUES ($1, 'Other bank')`, [
      other,
    ]);
    await db.query(`UPDATE applications SET tenant_id = $2 WHERE id = $1`, [
      r.id,
      other,
    ]);
    expect(
      ((await funnel(day()).expect(200)).body as OriginationFunnel).submitted,
    ).toBe(2);
  });

  it('Refused caller: Paolo without reports.view gets 403', async () => {
    expect((await funnel(day(), 'paolo').expect(403)).body.code).toBe(
      'forbidden',
    );
  });

  it('Invalid period: From after To is date_range_invalid, an impossible day is date_invalid', async () => {
    const reversed = await funnel({
      from: '2026-11-30',
      to: '2026-11-01',
    }).expect(400);
    expect(reversed.body.errors).toEqual([
      { field: 'from', code: 'date_range_invalid' },
    ]);
    const impossible = await funnel({
      from: '2026-02-30',
      to: '2026-11-01',
    }).expect(400);
    expect(impossible.body.errors).toEqual([
      { field: 'from', code: 'date_invalid' },
    ]);
  });

  it('One automatic, one after review: 1 auto-approved, 1 after review, 50% straight through', async () => {
    await f1f2();
    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body.paths).toEqual({
      auto: 1,
      afterReview: 1,
      straightThroughRate: 50,
    });
  });

  it('Counter-offer in pesos: requested ₱400,000.00, approved ₱270,000.00, booked ₱150,000.00, reduced ₱80,000.00', async () => {
    await f1f2();
    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body.value).toEqual({
      requested: '400000.00',
      approved: '270000.00',
      booked: '150000.00',
      counterOfferReduction: '80000.00',
    });
  });

  it('Stalled steps: Joel awaiting review, Maria signed but not booked, the rest 0', async () => {
    await f1f2({ approveJoel: false, bookMaria: false });
    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body.stalls).toEqual([
      { stage: 'awaiting_review', count: 1 },
      { stage: 'awaiting_approval', count: 0 },
      { stage: 'not_signed', count: 0 },
      { stage: 'not_booked', count: 1 },
      { stage: 'booking_requested', count: 0 },
      { stage: 'booking_failed', count: 0 },
    ]);
  });

  it("Who is waiting: Rina lists signed-not-booked and sees Maria's reference, ₱150,000.00, 0 days", async () => {
    const { m } = await f1f2({ approveJoel: false, bookMaria: false });
    const body = (await cases({ ...day(), stage: 'not_booked' }).expect(200))
      .body as StalledCase[];
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({
      id: m.id,
      reference: m.reference,
      applicant: maria.name,
      amount: '150000.00',
      daysWaiting: 0,
    });
    expect(Number.isNaN(Date.parse(body[0].since))).toBe(false);
  });

  it('Counts without names: Leo gets the funnel but 403 on a stalled list', async () => {
    await f1f2({ approveJoel: false, bookMaria: false });
    await funnel(day(), 'leo').expect(200);
    expect(
      (await cases({ ...day(), stage: 'not_booked' }, 'leo').expect(403)).body
        .code,
    ).toBe('forbidden');
  });

  it('Longest waiting first: Maria signed three days ago comes before Joel signed today', async () => {
    const { m, j } = await f1f2({ bookMaria: false });
    await db.query(
      `UPDATE application_events SET at = at - interval '3 days' WHERE application_id = $1`,
      [m.id],
    );
    const body = (await cases({ ...day(), stage: 'not_booked' }).expect(200))
      .body as StalledCase[];
    expect(body.map((c) => [c.id, c.daysWaiting])).toEqual([
      [m.id, 3],
      [j.id, 0],
    ]);
  });

  it('the list follows the period rules: date_invalid and date_range_invalid', async () => {
    const impossible = await cases({
      stage: 'not_booked',
      from: '2026-02-30',
      to: '2026-11-01',
    }).expect(400);
    expect(impossible.body.errors).toEqual([
      { field: 'from', code: 'date_invalid' },
    ]);
    const reversed = await cases({
      stage: 'not_booked',
      from: '2026-11-30',
      to: '2026-11-01',
    }).expect(400);
    expect(reversed.body.errors).toEqual([
      { field: 'from', code: 'date_range_invalid' },
    ]);
  });

  it('an unknown step is stage_invalid', async () => {
    const res = await cases({ ...day(), stage: 'lost' }).expect(400);
    expect(res.body.errors).toEqual([
      { field: 'stage', code: 'stage_invalid' },
    ]);
  });

  it('A week with F1, F2 and Rosa today: seven days, today with 3 submitted and 1 booked', async () => {
    await f1f2();
    const body = (
      await funnel({ from: daysBefore(today(), 6), to: today() }).expect(200)
    ).body as OriginationFunnel;
    expect(body.daily).toHaveLength(7);
    expect(body.daily[0]).toEqual({
      day: daysBefore(today(), 6),
      submitted: 0,
      booked: 0,
    });
    expect(body.daily[6]).toEqual({ day: today(), submitted: 3, booked: 1 });
  });

  it('Bureau outage and a booking retry: referred, not declined; the failed booking is booked on retry', async () => {
    // Bureau down: Maria's application is referred for manual review, not declined.
    registry.setMode('bureau', 'outage');
    await apply(maria.id, '150000.00', 24, '78000.00');
    registry.setMode('bureau', 'ok');
    // Core down at release: the booking fails, then the retry books it.
    const m = await apply(maria.id, '100000.00', 12, '78000.00');
    await http()
      .post(`/applications/${m.id}/booking`)
      .set(as('marco'))
      .send({})
      .expect(200);
    registry.setMode('coreBooking', 'outage');
    await http()
      .post(`/applications/${m.id}/booking/release`)
      .set(as('lara'))
      .expect(503);
    registry.setMode('coreBooking', 'ok');
    await http()
      .post(`/applications/${m.id}/booking/release`)
      .set(as('lara'))
      .expect(200);

    const body = (await funnel(day()).expect(200)).body as OriginationFunnel;
    expect(body.outages).toEqual({
      decided: 1,
      referred: 1,
      declined: 0,
      bySource: [
        { source: 'bureau', cases: 1 },
        { source: 'kycAml', cases: 0 },
        { source: 'coreCustomer', cases: 0 },
      ],
      booking: { failures: 1, cases: 1, recovered: 1 },
      signature: { failures: 0, cases: 0, recovered: 0 },
    });
  });
});
