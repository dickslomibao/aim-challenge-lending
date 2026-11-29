import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  APPLICANT_SEED,
  REASON_CODES,
  seedAccess,
  seedDecisioning,
  seedProducts,
  type DecisioningConfigView,
} from '@whitebank/base';
import { CoreUnavailableError } from '@whitebank/contracts';
import 'dotenv/config';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { SimulatedBureau } from '../src/adapters/simulated-credit-data';
import { SimulatorRegistry } from '../src/adapters/simulator-registry';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

const TEST_URL = process.env.TEST_DATABASE_URL;
const USERS = {
  leo: 'leo.santiago@whitebank.test',
  marco: 'marco.bautista@whitebank.test',
  paolo: 'paolo.tan@whitebank.test',
} as const;

describe('Decisioning and simulated services API (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  const tokens: Partial<Record<keyof typeof USERS, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: keyof typeof USERS) => ({
    Authorization: `Bearer ${tokens[who]}`,
  });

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
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    registry = app.get(SimulatorRegistry);
  });

  beforeEach(async () => {
    await db.query(
      'TRUNCATE product_rates, product_versions, products, authority_limits, user_roles, role_permissions, permissions, roles, users, tenants CASCADE',
    );
    await seedAccess(db);
    await seedProducts(db);
    await seedDecisioning(db);
    for (const s of registry.list()) registry.setMode(s.key, 'ok');
    for (const [who, email] of Object.entries(USERS)) {
      const res = await http()
        .post('/auth/login')
        .send({ email, password: '12345678' });
      tokens[who as keyof typeof USERS] = res.body.token;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('GET /decisioning/config', () => {
    it('returns rule set v1 to the tenant administrator', async () => {
      const res = await http()
        .get('/decisioning/config')
        .set(as('leo'))
        .expect(200);
      const config = res.body as DecisioningConfigView;
      expect(config.ruleSet.version).toBe(1);
      expect(
        config.ruleSet.rules.map((r) => [r.order, r.type, r.code]),
      ).toEqual([
        [1, 'knockout', 'KO_AGE'],
        [2, 'knockout', 'KO_SANCTIONS'],
        [3, 'knockout', 'KO_DEFAULT'],
        [4, 'referral', 'REF_DTI_ABOVE_CAP'],
        [5, 'referral', 'REF_THIN_FILE'],
        [6, 'referral', 'REF_AMOUNT_ABOVE_AUTO'],
        [7, 'referral', 'REF_IDENTITY'],
      ]);
      expect(config.ruleSet.rules[0]).toMatchObject({
        kind: 'age',
        parameters: { minAge: 21, maxAge: 65 },
        sources: ['applicant'],
      });
      expect(config.ruleSet.scorecard.base).toBe(560);
      expect(config.ruleSet.scorecard.scale).toEqual({ min: 450, max: 820 });
      expect(config.ruleSet.scorecard.factors.map((f) => f.key)).toEqual([
        'years',
        'bureauFile',
        'dti',
        'salaryInflows',
        'missedPayment',
      ]);
      expect(config.ruleSet.scorecard.factors[2].points).toEqual([
        { when: 'Below 25%', points: 45, perYear: false },
        { when: '25% to below 35%', points: 25, perYear: false },
        { when: '35% to below 45%', points: 0, perYear: false },
        { when: '45% or more', points: -35, perYear: false },
      ]);
      expect(config.ruleSet.bands).toEqual([
        { outcome: 'decline', minScore: null, maxScore: 599 },
        { outcome: 'refer', minScore: 600, maxScore: 699 },
        { outcome: 'autoApprove', minScore: 700, maxScore: null },
      ]);
      expect(config.ruleSet.grades.map((g) => [g.grade, g.minScore])).toEqual([
        ['A', 740],
        ['B', 700],
        ['C', 600],
        ['D', 560],
        ['E', null],
      ]);
      expect(config.reasonCodes.map((r) => r.code)).toEqual(
        REASON_CODES.map((r) => r.code),
      );
      expect(
        config.reasonCodes.find((r) => r.code === 'REF_THIN_FILE'),
      ).toEqual({
        code: 'REF_THIN_FILE',
        type: 'refer',
        staff: 'Thin bureau file: under 12 months of history.',
        borrower: 'We could not confirm enough credit history.',
      });
      expect(config.unavailableCodes).toEqual([
        'REF_BUREAU_UNAVAILABLE',
        'REF_KYC_UNAVAILABLE',
        'REF_CORE_UNAVAILABLE',
      ]);
      expect(config.productLimits).toEqual([
        { product: 'Personal loan', amount: '300000.00' },
      ]);
    });

    it('refuses loan operations without decisioning.view', async () => {
      const res = await http()
        .get('/decisioning/config')
        .set(as('marco'))
        .expect(403);
      expect(res.body).toMatchObject({ code: 'forbidden' });
    });

    it('requires a session', async () => {
      const res = await http().get('/decisioning/config').expect(401);
      expect(res.body).toMatchObject({ code: 'unauthenticated' });
    });

    it('seeds idempotently', async () => {
      await seedDecisioning(db);
      await seedProducts(db);
      const [counts] = await db.query<
        {
          sets: number;
          rules: number;
          factors: number;
          bands: number;
          grades: number;
          reasons: number;
          limit: string;
        }[]
      >(
        `SELECT (SELECT count(*) FROM rule_sets WHERE status = 'published')::int AS sets,
                (SELECT count(*) FROM policy_rules)::int AS rules,
                (SELECT count(*) FROM scorecard_factors)::int AS factors,
                (SELECT count(*) FROM score_bands)::int AS bands,
                (SELECT count(*) FROM risk_grades)::int AS grades,
                (SELECT count(*) FROM reason_codes)::int AS reasons,
                (SELECT auto_approve_max_amount::text FROM product_versions LIMIT 1) AS limit`,
      );
      expect(counts).toEqual({
        sets: 1,
        rules: 7,
        factors: 10,
        bands: 3,
        grades: 5,
        reasons: 16,
        limit: '300000.00',
      });
    });

    it('keeps one published rule set per bank (database rule)', async () => {
      await expect(
        db.query(
          `INSERT INTO rule_sets (tenant_id, version, status, score_base, score_min, score_max)
           SELECT tenant_id, 2, 'published', 560, 450, 820 FROM rule_sets LIMIT 1`,
        ),
      ).rejects.toThrow(/rule_sets_one_published/);
    });
  });

  describe('simulated services', () => {
    it('lists the six simulators with their mode and seeded responses', async () => {
      const res = await http()
        .get('/simulated-services')
        .set(as('leo'))
        .expect(200);
      const list = res.body as {
        key: string;
        port: string;
        mode: string;
        responses: { subject: string; response: string }[];
      }[];
      expect(list.map((s) => [s.key, s.port, s.mode])).toEqual([
        ['bureau', 'CreditBureau', 'ok'],
        ['kycAml', 'KycAmlCheck', 'ok'],
        ['coreCustomer', 'CoreCustomerProfile', 'ok'],
        ['coreCatalogue', 'CoreProductCatalog', 'ok'],
        ['eSignature', 'ESignature', 'ok'],
        ['coreBooking', 'CoreLoanBooking', 'ok'],
      ]);
      expect(list[1].responses).toContainEqual({
        subject: 'Rosa Villanueva',
        response: 'Identity verified · sanctions list hit',
      });
    });

    it('switches the bureau to outage for the next call, without a restart', async () => {
      const res = await http()
        .patch('/simulated-services/bureau')
        .set(as('leo'))
        .send({ mode: 'outage' })
        .expect(200);
      expect(res.body).toMatchObject({ key: 'bureau', mode: 'outage' });
      const list = await http()
        .get('/simulated-services')
        .set(as('leo'))
        .expect(200);
      expect(
        (list.body as { key: string; mode: string }[]).find(
          (s) => s.key === 'bureau',
        )?.mode,
      ).toBe('outage');
      await expect(
        app.get(SimulatedBureau).getReport(APPLICANT_SEED.maria.id),
      ).rejects.toBeInstanceOf(CoreUnavailableError);
    });

    it('answers 400 validation for an unknown mode and 404 for an unknown service', async () => {
      const bad = await http()
        .patch('/simulated-services/bureau')
        .set(as('leo'))
        .send({ mode: 'broken' })
        .expect(400);
      expect(bad.body).toMatchObject({ code: 'validation' });
      expect(bad.body.errors).toContainEqual(
        expect.objectContaining({ field: 'mode' }),
      );
      const missing = await http()
        .patch('/simulated-services/xyz')
        .set(as('leo'))
        .send({ mode: 'outage' })
        .expect(404);
      expect(missing.body).toMatchObject({ code: 'not_found' });
    });

    it('refuses a loan officer and leaves the mode unchanged', async () => {
      const res = await http()
        .patch('/simulated-services/bureau')
        .set(as('paolo'))
        .send({ mode: 'outage' })
        .expect(403);
      expect(res.body).toMatchObject({ code: 'forbidden' });
      expect(registry.list().find((s) => s.key === 'bureau')?.mode).toBe('ok');
      await http().get('/simulated-services').set(as('paolo')).expect(403);
    });
  });
});
