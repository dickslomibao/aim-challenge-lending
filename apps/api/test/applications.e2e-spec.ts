import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  APPLICANT_SEED,
  CLOCK,
  decide,
  fixedClock,
  loadDecisionRuleSet,
  seedAccess,
  seedApplicants,
  seedDecisioning,
  seedProducts,
  type ApplicationDetail,
  type ApplicationSummary,
  type ApplicantView,
} from '@whitebank/base';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { SimulatedBureau } from '../src/adapters/simulated-credit-data';
import { SimulatorRegistry } from '../src/adapters/simulator-registry';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

const TEST_URL = process.env.TEST_DATABASE_URL;
const USERS = {
  paolo: 'paolo.tan@whitebank.test',
  rina: 'rina.aquino@whitebank.test',
  marco: 'marco.bautista@whitebank.test',
  leo: 'leo.santiago@whitebank.test',
} as const;
type Who = keyof typeof USERS;
const { maria, joel, rosa } = APPLICANT_SEED;

/** A valid application body; override any field. */
const body = (over: Record<string, unknown> = {}) => ({
  submitKey: randomUUID(),
  applicantId: maria.id,
  productCode: 'PL',
  amount: '150000.00',
  tenorMonths: 24,
  purpose: 'Home improvement',
  monthlyIncome: '78000.00',
  consents: { creditCheck: true, dataProcessing: true, terms: true },
  ...over,
});
const joelBody = (over: Record<string, unknown> = {}) =>
  body({
    applicantId: joel.id,
    amount: '200000.00',
    tenorMonths: 36,
    monthlyIncome: '60000.00',
    purpose: 'Education',
    ...over,
  });

describe('Loan applications API (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  const tokens: Partial<Record<Who, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });
  const submit = (payload: Record<string, unknown>, who: Who = 'paolo') =>
    http().post('/applications').set(as(who)).send(payload);
  const count = async (table: string) =>
    Number(
      (await db.query<{ n: string }[]>(`SELECT count(*) AS n FROM ${table}`))[0]
        .n,
    );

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
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      // The spec's numbers are for an application date of 28 Nov 2026.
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
      'TRUNCATE application_events, decisions, applications, applicants, product_rates, product_versions, products, authority_limits, user_roles, role_permissions, permissions, roles, users, tenants CASCADE',
    );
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

  describe('applicants', () => {
    it('lists the seeded applicants for a loan officer', async () => {
      const res = await http().get('/applicants').set(as('paolo')).expect(200);
      expect(res.body as ApplicantView[]).toEqual([
        expect.objectContaining({
          id: joel.id,
          name: 'Joel Reyes',
          dateOfBirth: '1996-02-20',
        }),
        expect.objectContaining({
          id: maria.id,
          name: 'Maria Santos',
          dateOfBirth: '1990-05-12',
          employer: 'Ayala Land Inc.',
        }),
        expect.objectContaining({
          id: rosa.id,
          name: 'Rosa Villanueva',
          dateOfBirth: '1979-09-03',
        }),
      ]);
    });

    it('refuses an approver', async () => {
      await http().get('/applicants').set(as('rina')).expect(403);
    });

    it('seeds idempotently', async () => {
      await seedApplicants(db);
      expect(await count('applicants')).toBe(3);
    });
  });

  describe('capture and validation', () => {
    it('F1 auto-approve: creates a valid application, decided and signed automatically (201)', async () => {
      const res = await submit(body()).expect(201);
      const app1 = res.body as ApplicationDetail;
      expect(app1).toMatchObject({
        reference: expect.stringMatching(/^APP-\d{4,}$/),
        // Auto-approved, then sent for e-signature automatically and signed (simulator).
        status: 'signed',
        amount: '150000.00',
        tenorMonths: 24,
        purpose: 'Home improvement',
        monthlyIncome: '78000.00',
        consents: {
          creditCheck: true,
          dataProcessing: true,
          termsVersion: 'v3.2',
        },
        createdBy: { name: 'Paolo Tan' },
        decision: { outcome: 'approved' },
      });
    });

    it('rejects amount and tenor outside the product limits and stores nothing', async () => {
      const res = await submit(
        body({ amount: '600000.00', tenorMonths: 48 }),
      ).expect(400);
      expect(res.body).toMatchObject({
        code: 'validation',
        errors: [
          { field: 'amount', code: 'amount_out_of_range' },
          { field: 'tenorMonths', code: 'tenor_out_of_range' },
        ],
      });
      expect(await count('applications')).toBe(0);
    });

    it('rejects an incomplete application and stores nothing', async () => {
      const res = await submit(
        body({
          monthlyIncome: undefined,
          consents: { creditCheck: true, dataProcessing: true, terms: false },
        }),
      ).expect(400);
      expect(res.body.errors).toEqual([
        { field: 'monthlyIncome', code: 'required' },
        { field: 'consents.terms', code: 'consent_required' },
      ]);
      expect(await count('applications')).toBe(0);
    });

    it('reports every other field error in one response and stores nothing', async () => {
      const res = await submit(
        body({
          amount: '150000.555',
          monthlyIncome: '0',
          applicantId: randomUUID(),
          productCode: 'XX',
        }),
      ).expect(400);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          { field: 'amount', code: 'amount_invalid' },
          { field: 'monthlyIncome', code: 'income_not_positive' },
          { field: 'applicantId', code: 'applicant_unknown' },
          { field: 'productCode', code: 'product_unknown' },
        ]),
      );
      expect(res.body.errors).toHaveLength(4);
      expect(await count('applications')).toBe(0);
    });

    it('refuses an approver and stores nothing', async () => {
      const res = await submit(body(), 'rina').expect(403);
      expect(res.body.code).toBe('forbidden');
      expect(await count('applications')).toBe(0);
    });

    it('requires a session to create or read', async () => {
      const post = await http().post('/applications').send(body()).expect(401);
      expect(post.body.code).toBe('unauthenticated');
      const get = await http().get('/applications').expect(401);
      expect(get.body.code).toBe('unauthenticated');
    });
  });

  describe('repeated submit', () => {
    it('returns the same application for the same key, without calling the simulators again', async () => {
      const payload = body();
      const first = await submit(payload).expect(201);
      const bureau = jest.spyOn(app.get(SimulatedBureau), 'getReport');
      const again = await submit(payload).expect(200);
      expect(again.body.id).toBe(first.body.id);
      expect(again.body.decision).toEqual(first.body.decision);
      expect(bureau).not.toHaveBeenCalled();
      bureau.mockRestore();
      expect(await count('applications')).toBe(1);
      expect(await count('decisions')).toBe(1);
    });

    it('refuses the same key for another request (409) and stores nothing for it', async () => {
      const payload = body();
      await submit(payload).expect(201);
      const res = await submit({
        ...joelBody(),
        submitKey: payload.submitKey,
      }).expect(409);
      expect(res.body.code).toBe('submit_key_reused');
      const rows = await db.query<unknown[]>(
        'SELECT 1 FROM applications WHERE applicant_id = $1',
        [joel.id],
      );
      expect(rows).toHaveLength(0);
    });
  });

  describe('automated decision', () => {
    it('F1: approves Maria with 746, grade A, 1.20% and ₱8,050.00 a month', async () => {
      const res = await submit(body()).expect(201);
      expect((res.body as ApplicationDetail).decision).toMatchObject({
        outcome: 'approved',
        score: 746,
        grade: 'A',
        rate: '1.20',
        monthlyPayment: '8050.00',
        reasonCodes: [],
      });
    });

    it('F2: refers Joel with 610, grade C, grey zone and thin file', async () => {
      const res = await submit(joelBody()).expect(201);
      const d = (res.body as ApplicationDetail).decision;
      expect(res.body.status).toBe('referred');
      expect(d).toMatchObject({ score: 610, grade: 'C', rate: null });
      expect(d.reasonCodes.map((r) => r.code)).toEqual([
        'REF_GREY_ZONE',
        'REF_THIN_FILE',
      ]);
    });

    it('declines Rosa on sanctions with no score', async () => {
      const res = await submit(
        body({ applicantId: rosa.id, amount: '100000.00', tenorMonths: 12 }),
      ).expect(201);
      expect(res.body.status).toBe('declined');
      expect(res.body.decision).toMatchObject({
        score: null,
        reasonCodes: [expect.objectContaining({ code: 'KO_SANCTIONS' })],
      });
    });

    it('refers an amount above the ₱300,000 auto-approve limit', async () => {
      const res = await submit(
        body({
          amount: '350000.00',
          tenorMonths: 36,
          monthlyIncome: '150000.00',
        }),
      ).expect(201);
      expect(res.body.status).toBe('referred');
      expect(
        (res.body as ApplicationDetail).decision.reasonCodes.map((r) => r.code),
      ).toEqual(['REF_AMOUNT_ABOVE_AUTO']);
    });
  });

  describe('unavailable services', () => {
    it('refers Maria for manual review when the bureau is down, not declined', async () => {
      registry.setMode('bureau', 'outage');
      const res = await submit(body()).expect(201);
      expect(res.body.status).toBe('referred');
      expect(res.body.decision).toMatchObject({
        score: null,
        unavailable: ['bureau'],
        reasonCodes: [
          expect.objectContaining({ code: 'REF_BUREAU_UNAVAILABLE' }),
        ],
      });
    });

    it('refers Joel when KYC and AML times out, after the deadline', async () => {
      registry.setMode('kycAml', 'timeout');
      const res = await submit(joelBody()).expect(201);
      expect(res.body.status).toBe('referred');
      expect(
        (res.body as ApplicationDetail).decision.reasonCodes.map((r) => r.code),
      ).toEqual(['REF_KYC_UNAVAILABLE']);
    });

    it('still declines Rosa on sanctions while the bureau is down, without the outage code', async () => {
      registry.setMode('bureau', 'outage');
      const res = await submit(
        body({ applicantId: rosa.id, amount: '100000.00', tenorMonths: 12 }),
      ).expect(201);
      const d = (res.body as ApplicationDetail).decision;
      expect(res.body.status).toBe('declined');
      expect(d.reasonCodes.map((r) => r.code)).toEqual(['KO_SANCTIONS']);
      expect(d.unavailable).toEqual(['bureau']);
    });
  });

  describe('reading applications', () => {
    it('lets the loan officer, an approver and loan operations read the same application', async () => {
      const { body: created } = await submit(body()).expect(201);
      const seen = await Promise.all(
        (['paolo', 'rina', 'marco'] as const).map((who) =>
          http().get(`/applications/${created.id}`).set(as(who)).expect(200),
        ),
      );
      for (const res of seen) {
        expect(res.body.id).toBe(created.id);
        expect(res.body.decision).toEqual(created.decision);
      }
      const list = await http()
        .get('/applications')
        .set(as('rina'))
        .expect(200);
      expect((list.body as ApplicationSummary[]).map((a) => a.id)).toEqual([
        created.id,
      ]);
    });

    it('lists newest first', async () => {
      const first = await submit(body()).expect(201);
      const second = await submit(joelBody()).expect(201);
      const list = await http()
        .get('/applications')
        .set(as('paolo'))
        .expect(200);
      expect((list.body as ApplicationSummary[]).map((a) => a.id)).toEqual([
        second.body.id,
        first.body.id,
      ]);
    });

    it('refuses the tenant administrator', async () => {
      const res = await http().get('/applications').set(as('leo')).expect(403);
      expect(res.body.code).toBe('forbidden');
    });

    it('answers 404 for an unknown or malformed id', async () => {
      for (const id of [randomUUID(), 'not-a-uuid']) {
        const res = await http()
          .get(`/applications/${id}`)
          .set(as('paolo'))
          .expect(404);
        expect(res.body.code).toBe('not_found');
      }
    });

    it("shows the decision's rule set version, inputs and rule results", async () => {
      const { body: created } = await submit(body()).expect(201);
      const res = await http()
        .get(`/applications/${created.id}`)
        .set(as('marco'))
        .expect(200);
      const d = (res.body as ApplicationDetail).decision;
      expect(d.ruleSet.version).toBe(1);
      expect(d.inputs).toMatchObject({
        applicationDate: '2026-11-28',
        dtiPercent: '20.19',
        bureau: { file: 'full', historyMonths: 96 },
        kycAml: { identityVerified: true, watchlistHit: false },
        customer: { customerSince: '2020-03-15' },
      });
      expect(d.ruleResults).toHaveLength(7);
      expect(d.ruleResults.every((r) => r.result === 'passed')).toBe(true);
      expect(d.ruleResults[0]).toMatchObject({ code: 'KO_AGE', name: 'Age' });
      expect(d.scoreLines).toContainEqual({
        factor: 'years',
        name: 'Years as a customer',
        points: 66,
      });
    });

    it('shows the history: submitted by Paolo, then decided by the system', async () => {
      const { body: created } = await submit(joelBody()).expect(201);
      const res = await http()
        .get(`/applications/${created.id}`)
        .set(as('paolo'))
        .expect(200);
      const history = (res.body as ApplicationDetail).history;
      expect(history).toEqual([
        expect.objectContaining({
          action: 'submitted',
          actor: expect.objectContaining({ name: 'Paolo Tan' }),
        }),
        expect.objectContaining({
          action: 'decided',
          actor: null,
          detail: {
            outcome: 'referred',
            reasonCodes: ['REF_GREY_ZONE', 'REF_THIN_FILE'],
          },
        }),
      ]);
      for (const e of history) expect(Date.parse(e.at)).not.toBeNaN();
    });
  });

  describe('reproducible decisions', () => {
    it('gives the same outcome, score, grade and codes when the stored inputs are decided again', async () => {
      await submit(body()).expect(201);
      await submit(joelBody()).expect(201);
      await submit(
        body({ applicantId: rosa.id, amount: '100000.00', tenorMonths: 12 }),
      ).expect(201);

      const rows = await db.query<
        {
          tenant_id: string;
          product_version_id: string;
          rule_set_id: string;
          outcome: string;
          score: number | null;
          grade: string | null;
          reason_codes: string[];
          inputs: Parameters<typeof decide>[0];
        }[]
      >(
        `SELECT a.tenant_id, a.product_version_id, d.rule_set_id, d.outcome, d.score, d.grade,
                d.reason_codes, d.inputs
           FROM decisions d JOIN applications a ON a.id = d.application_id`,
      );
      expect(rows).toHaveLength(3);
      for (const row of rows) {
        const ruleSet = await loadDecisionRuleSet(db.manager, {
          tenantId: row.tenant_id,
          productVersionId: row.product_version_id,
          ruleSetId: row.rule_set_id,
        });
        const again = decide(row.inputs, ruleSet!);
        expect({
          outcome: again.outcome,
          score: again.score,
          grade: again.grade,
          reasonCodes: again.reasonCodes,
        }).toEqual({
          outcome: row.outcome,
          score: row.score,
          grade: row.grade,
          reasonCodes: row.reason_codes,
        });
      }
    });
  });
});
