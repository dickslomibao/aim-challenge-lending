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
  ben: 'ben.ocampo@whitebank.test',
} as const;
type Who = keyof typeof USERS;
const { maria, joel, rosa } = APPLICANT_SEED;
/** Applications are stamped with the real time; count on today's Manila day. */
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(
    new Date(),
  );

describe('Paged lists (e2e)', () => {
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

  type Page<T> = { items: T[]; total: number; page: number; pageSize: number };
  const list = (query: Record<string, string>, who: Who = 'rina') =>
    http().get('/applications').query(query).set(as(who));
  /** Joel's referral with a counter-offer for `amount`, left awaiting approval. */
  const awaiting = async (amount: string) => {
    const j = await apply(joel.id, '200000.00', 36, '60000.00');
    await http()
      .post(`/applications/${j.id}/recommendation`)
      .set(as('paolo'))
      .send({
        outcome: 'counter_offer',
        amount,
        tenorMonths: 36,
        reasonCode: 'CO_THIN_FILE_LIMIT',
        note: 'Thin file: lower amount while the credit history grows.',
      })
      .expect(200);
    return j;
  };

  it('Full list without paging: all applications come back as an array', async () => {
    await f1f2({ approveJoel: false });
    const body = (await list({}).expect(200)).body as ApplicationDetail[];
    expect(Array.isArray(body)).toBe(true);
    expect(body).toHaveLength(3);
  });

  it('Search, filter and page: q=joel returns only his applications with the total', async () => {
    await f1f2({ approveJoel: false });
    const body = (
      await list({ q: 'joel', page: '1', pageSize: '10' }).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(body).toMatchObject({ total: 1, page: 1, pageSize: 10 });
    expect(body.items.map((a) => a.applicant.name)).toEqual(['Joel Reyes']);
    // Pages split the rest: 1 per page puts the 3 applications on 3 pages.
    const second = (
      await list({ page: '2', pageSize: '10', status: 'declined' }).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(second).toMatchObject({ total: 1, items: [] });
  });

  it('filters by status, product and submission day', async () => {
    await f1f2({ approveJoel: false });
    const declined = (
      await list({ status: 'declined', pageSize: '10' }).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(declined.items.map((a) => a.applicant.name)).toEqual([
      'Rosa Villanueva',
    ]);
    const product = (await list({ product: 'PL', pageSize: '10' }).expect(200))
      .body as Page<ApplicationDetail>;
    expect(product.total).toBe(3);
    const later = (
      await list({ from: '2099-01-01', pageSize: '10' }).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(later.total).toBe(0);
    const day = (
      await list({ from: today(), to: today(), pageSize: '10' }).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(day.total).toBe(3);
  });

  it("Above the approver's limit: Ben sees only Joel's ₱120,000 case", async () => {
    const big = await awaiting('120000.00');
    await awaiting('80000.00');
    const body = (
      await list(
        { status: 'recommended', limit: 'above', pageSize: '10' },
        'ben',
      ).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(body.items.map((a) => a.id)).toEqual([big.id]);
    const within = (
      await list(
        { status: 'recommended', limit: 'within', pageSize: '10' },
        'ben',
      ).expect(200)
    ).body as Page<ApplicationDetail>;
    expect(within.total).toBe(1);
  });

  it('rejects invalid paging and filters with field codes', async () => {
    const res = await list({
      page: '0',
      pageSize: '25',
      status: 'nope',
      from: '2026-02-30',
      limit: 'sideways',
    }).expect(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        { field: 'page', code: 'page_invalid' },
        { field: 'pageSize', code: 'page_size_invalid' },
        { field: 'status', code: 'status_invalid' },
        { field: 'from', code: 'date_invalid' },
        { field: 'limit', code: 'limit_invalid' },
      ]),
    );
  });

  it('Users by role and search: approvers are Ben and Rina, total 2', async () => {
    const users = (query: Record<string, string>) =>
      http().get('/users').query(query).set(as('leo'));
    const approvers = (await users({ role: 'approver', page: '1' }).expect(200))
      .body as Page<{ name: string }>;
    expect(approvers.total).toBe(2);
    expect(approvers.items.map((u) => u.name).sort()).toEqual([
      'Ben Ocampo',
      'Rina Aquino',
    ]);
    const rina = (await users({ q: 'RINA', pageSize: '10' }).expect(200))
      .body as Page<{ name: string }>;
    expect(rina.items.map((u) => u.name)).toEqual(['Rina Aquino']);
    // Without paging: every user, as before.
    expect(Array.isArray((await users({}).expect(200)).body)).toBe(true);
    const bad = await users({ status: 'gone', role: '!', page: '1' }).expect(
      400,
    );
    expect(bad.body.errors).toEqual(
      expect.arrayContaining([
        { field: 'role', code: 'role_invalid' },
        { field: 'status', code: 'status_invalid' },
      ]),
    );
  });
});
