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
  ben: 'ben.ocampo@whitebank.test',
  marco: 'marco.bautista@whitebank.test',
  lara: 'lara.gomez@whitebank.test',
} as const;
type Who = keyof typeof USERS;
const { maria, joel } = APPLICANT_SEED;

const counterOffer = (over: Record<string, unknown> = {}) => ({
  outcome: 'counter_offer',
  amount: '120000.00',
  tenorMonths: 36,
  reasonCode: 'CO_THIN_FILE_LIMIT',
  note: 'Thin file: lower amount while the credit history grows.',
  ...over,
});

describe('Referral review and approval (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  let core: SimulatedCoreBooking;
  const tokens: Partial<Record<Who, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });
  const post = (id: string, path: string, who: Who, body: object = {}) =>
    http().post(`/applications/${id}/${path}`).set(as(who)).send(body);
  const read = async (id: string) =>
    (await http().get(`/applications/${id}`).set(as('paolo')).expect(200))
      .body as ApplicationDetail;

  /** Joel's F2 application: referred, 610, grade C. */
  const joelCase = async () => {
    const res = await http()
      .post('/applications')
      .set(as('paolo'))
      .send({
        submitKey: randomUUID(),
        applicantId: joel.id,
        productCode: 'PL',
        amount: '200000.00',
        tenorMonths: 36,
        purpose: 'Education',
        monthlyIncome: '60000.00',
        consents: { creditCheck: true, dataProcessing: true, terms: true },
      })
      .expect(201);
    const a = res.body as ApplicationDetail;
    expect(a.status).toBe('referred');
    return a;
  };
  /** Maria's F1 application: auto-approved. */
  const mariaCase = async () =>
    (
      await http()
        .post('/applications')
        .set(as('paolo'))
        .send({
          submitKey: randomUUID(),
          applicantId: maria.id,
          productCode: 'PL',
          amount: '150000.00',
          tenorMonths: 24,
          purpose: 'Home improvement',
          monthlyIncome: '78000.00',
          consents: { creditCheck: true, dataProcessing: true, terms: true },
        })
        .expect(201)
    ).body as ApplicationDetail;
  const recommended = async () => {
    const a = await joelCase();
    await post(a.id, 'recommendation', 'paolo', counterOffer()).expect(200);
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
      'TRUNCATE application_events, decisions, applications, applicants, product_rates, product_versions, products, authority_limits, user_roles, role_permissions, permissions, roles, users, tenants CASCADE',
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

  it('lists the reason codes an officer can give, only to terms.recommend', async () => {
    const res = await http()
      .get('/applications/review-reasons')
      .set(as('paolo'))
      .expect(200);
    const codes = res.body as { code: string; type: string }[];
    expect(codes.map((c) => c.code)).toEqual(
      expect.arrayContaining([
        'OVR_INCOME_VERIFIED',
        'CO_THIN_FILE_LIMIT',
        'SC_LOW_SCORE',
      ]),
    );
    expect(codes.every((c) => c.type !== 'refer')).toBe(true);
    await http()
      .get('/applications/review-reasons')
      .set(as('rina'))
      .expect(403);
  });

  describe('information requests', () => {
    it('Statements requested and received: items tracked, status still referred', async () => {
      const a = await joelCase();
      await post(a.id, 'info-requests', 'paolo', {
        items: ['bank_statements_3m', 'payslips_3m'],
      }).expect(200);
      const res = await post(a.id, 'info-received', 'paolo', {
        items: ['bank_statements_3m'],
        verifiedMonthlyIncome: '60000',
      }).expect(200);
      const after = res.body as ApplicationDetail;
      expect(after.status).toBe('referred');
      expect(after.infoRequests).toEqual([
        expect.objectContaining({
          item: 'bank_statements_3m',
          requestedBy: expect.objectContaining({ name: 'Paolo Tan' }),
          receivedBy: expect.objectContaining({ name: 'Paolo Tan' }),
        }),
        expect.objectContaining({ item: 'payslips_3m', receivedAt: null }),
      ]);
      expect(after.history.slice(-2)).toMatchObject([
        {
          action: 'info_requested',
          actor: { name: 'Paolo Tan' },
          detail: { items: ['bank_statements_3m', 'payslips_3m'] },
        },
        {
          action: 'info_received',
          actor: { name: 'Paolo Tan' },
          detail: {
            items: ['bank_statements_3m'],
            verifiedMonthlyIncome: '60000.00',
          },
        },
      ]);
    });

    it('Documents only from the list, once while waiting: known items, not outstanding, receipts only for requests', async () => {
      const a = await joelCase();
      const none = await post(a.id, 'info-requests', 'paolo', {
        items: [],
      }).expect(400);
      expect(none.body.errors).toEqual([
        { field: 'items', code: 'items_required' },
      ]);
      const unknown = await post(a.id, 'info-requests', 'paolo', {
        items: ['fax'],
      }).expect(400);
      expect(unknown.body.errors).toEqual([
        { field: 'items', code: 'item_invalid' },
      ]);
      await post(a.id, 'info-requests', 'paolo', {
        items: ['valid_id'],
      }).expect(200);
      const twice = await post(a.id, 'info-requests', 'paolo', {
        items: ['valid_id'],
      }).expect(400);
      expect(twice.body.errors).toEqual([
        { field: 'items', code: 'item_already_requested' },
      ]);
      const notAsked = await post(a.id, 'info-received', 'paolo', {
        items: ['payslips_3m'],
      }).expect(400);
      expect(notAsked.body.errors).toEqual([
        { field: 'items', code: 'item_not_requested' },
      ]);
    });

    it('requests the same document once when two requests arrive together: one 200, one 400', async () => {
      const a = await joelCase();
      const results = await Promise.all([
        post(a.id, 'info-requests', 'paolo', { items: ['bank_statements_3m'] }),
        post(a.id, 'info-requests', 'paolo', { items: ['bank_statements_3m'] }),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
      const refused = results.find((r) => r.status === 400)!;
      expect(refused.body.errors).toEqual([
        { field: 'items', code: 'item_already_requested' },
      ]);
      const waiting = (await read(a.id)).infoRequests.filter(
        (r) => r.item === 'bank_statements_3m' && r.receivedAt === null,
      );
      expect(waiting).toHaveLength(1);
    });

    it('Approver cannot record information: only the loan officer does, approvers get 403', async () => {
      const a = await joelCase();
      for (const path of ['info-requests', 'info-received'])
        expect(
          (
            await post(a.id, path, 'rina', {
              items: ['bank_statements_3m'],
            }).expect(403)
          ).body.code,
        ).toBe('forbidden');
    });

    it('Invalid verified income: 400 income_not_positive, nothing recorded', async () => {
      const a = await joelCase();
      await post(a.id, 'info-requests', 'paolo', {
        items: ['bank_statements_3m'],
      }).expect(200);
      const res = await post(a.id, 'info-received', 'paolo', {
        items: ['bank_statements_3m'],
        verifiedMonthlyIncome: '0',
      }).expect(400);
      expect(res.body.errors).toEqual([
        { field: 'verifiedMonthlyIncome', code: 'income_not_positive' },
      ]);
      expect((await read(a.id)).history.map((e) => e.action)).not.toContain(
        'info_received',
      );
    });

    it('refuses a case that is not referred', async () => {
      const auto = await mariaCase();
      const res = await post(auto.id, 'info-requests', 'paolo', {
        items: ['bank_statements_3m'],
      }).expect(409);
      expect(res.body.code).toBe('not_reviewable');
    });
  });

  describe('recommendation', () => {
    it('F2 counter-offer: ₱120,000 / 36 months at 1.60% is ₱5,253.33 a month', async () => {
      const a = await joelCase();
      const res = await post(
        a.id,
        'recommendation',
        'paolo',
        counterOffer(),
      ).expect(200);
      const after = res.body as ApplicationDetail;
      expect(after.status).toBe('recommended');
      expect(after.recommendation).toMatchObject({
        outcome: 'counter_offer',
        amount: '120000.00',
        tenorMonths: 36,
        rate: '1.60',
        monthlyPayment: '5253.33',
        reason: { code: 'CO_THIN_FILE_LIMIT' },
        note: 'Thin file: lower amount while the credit history grows.',
        recommendedBy: { name: 'Paolo Tan' },
        decision: null,
        round: 1,
      });
      // The requested terms and the decision record do not change.
      expect(after.amount).toBe('200000.00');
      expect(after.decision).toMatchObject({ outcome: 'referred', score: 610 });
    });

    it('Reason must match the recommendation: reason_mismatch and reason_required', async () => {
      const a = await joelCase();
      const mismatch = await post(
        a.id,
        'recommendation',
        'paolo',
        counterOffer({ reasonCode: 'OVR_INCOME_VERIFIED' }),
      ).expect(400);
      expect(mismatch.body.errors).toEqual([
        { field: 'reasonCode', code: 'reason_mismatch' },
      ]);
      const missing = await post(
        a.id,
        'recommendation',
        'paolo',
        counterOffer({ reasonCode: undefined }),
      ).expect(400);
      expect(missing.body.errors).toEqual([
        { field: 'reasonCode', code: 'reason_required' },
      ]);
      expect((await read(a.id)).status).toBe('referred');
    });

    it('Counter-offer outside the product limits: amount_out_of_range', async () => {
      const a = await joelCase();
      const res = await post(
        a.id,
        'recommendation',
        'paolo',
        counterOffer({ amount: '600000.00' }),
      ).expect(400);
      expect(res.body.errors).toEqual([
        { field: 'amount', code: 'amount_out_of_range' },
      ]);
    });

    it('requires a note and a known outcome', async () => {
      const a = await joelCase();
      const res = await post(a.id, 'recommendation', 'paolo', {
        outcome: 'maybe',
        reasonCode: 'CO_THIN_FILE_LIMIT',
      }).expect(400);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([
          { field: 'outcome', code: 'outcome_invalid' },
          { field: 'note', code: 'note_required' },
        ]),
      );
    });

    it('Only referred cases: 409 not_reviewable for an auto-approved or recommended case', async () => {
      const auto = await mariaCase();
      expect(
        (
          await post(auto.id, 'recommendation', 'paolo', counterOffer()).expect(
            409,
          )
        ).body.code,
      ).toBe('not_reviewable');
      const a = await recommended();
      expect(
        (
          await post(a.id, 'recommendation', 'paolo', counterOffer()).expect(
            409,
          )
        ).body.code,
      ).toBe('not_reviewable');
    });

    it('Refused recommender: Rina has no terms.recommend', async () => {
      const a = await joelCase();
      expect(
        (await post(a.id, 'recommendation', 'rina', counterOffer()).expect(403))
          .body.code,
      ).toBe('forbidden');
    });
  });

  describe('approval within authority', () => {
    it('F2 approved by Rina after Paolo recorded the statements', async () => {
      const a = await joelCase();
      await post(a.id, 'info-requests', 'paolo', {
        items: ['bank_statements_3m'],
      }).expect(200);
      await post(a.id, 'info-received', 'paolo', {
        items: ['bank_statements_3m'],
        verifiedMonthlyIncome: '60000.00',
      }).expect(200);
      await post(a.id, 'recommendation', 'paolo', counterOffer()).expect(200);
      const res = await post(a.id, 'approval', 'rina', {
        action: 'approve',
      }).expect(200);
      const after = res.body as ApplicationDetail;
      // Approved, then sent for e-signature automatically and signed (simulator).
      expect(after.status).toBe('signed');
      expect(after.recommendation).toMatchObject({
        decision: 'approved',
        decidedBy: { name: 'Rina Aquino' },
      });
      expect(after.history.slice(-3)).toMatchObject([
        { action: 'approval_approved', actor: { name: 'Rina Aquino' } },
        {
          action: 'sent_for_signature',
          actor: null,
          detail: { automatic: true },
        },
        { action: 'signed', actor: null },
      ]);
    });

    it('Approved terms shown: the approved counter-offer, the request kept as submitted', async () => {
      const a = await joelCase();
      expect(a.approvedTerms).toBeNull();
      await post(a.id, 'recommendation', 'paolo', counterOffer()).expect(200);
      const pending = await read(a.id);
      // Recommended but not approved yet: nothing approved.
      expect(pending.approvedTerms).toBeNull();
      const after = (
        await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(200)
      ).body as ApplicationDetail;
      expect(after).toMatchObject({
        amount: '200000.00',
        tenorMonths: 36,
        approvedTerms: { amount: '120000.00', tenorMonths: 36 },
      });
      const list = await http()
        .get('/applications')
        .set(as('paolo'))
        .expect(200);
      expect(list.body).toEqual([
        expect.objectContaining({
          id: a.id,
          amount: '200000.00',
          approvedTerms: { amount: '120000.00', tenorMonths: 36 },
        }),
      ]);
    });

    it('Ben is blocked above his limit for every action; Rina can still decide', async () => {
      const a = await recommended();
      for (const body of [
        { action: 'approve' },
        { action: 'decline', note: 'Too risky' },
        { action: 'return', note: 'Check the employer' },
      ]) {
        const res = await post(a.id, 'approval', 'ben', body).expect(403);
        expect(res.body.code).toBe('authority_exceeded');
      }
      expect((await read(a.id)).status).toBe('recommended');
      await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(200);
    });

    it('A decline recommendation uses the requested amount', async () => {
      const a = await joelCase();
      await post(a.id, 'recommendation', 'paolo', {
        outcome: 'decline',
        reasonCode: 'SC_LOW_SCORE',
        note: 'Income does not support it',
      }).expect(200);
      // Joel asked for ₱200,000: above Ben's ₱100,000, within Rina's ₱1,000,000.
      expect(
        (await post(a.id, 'approval', 'ben', { action: 'approve' }).expect(403))
          .body.code,
      ).toBe('authority_exceeded');
      const res = await post(a.id, 'approval', 'rina', {
        action: 'approve',
      }).expect(200);
      expect((res.body as ApplicationDetail).status).toBe('declined');
    });

    it('Recommender cannot approve: 403 maker_checker', async () => {
      await db.query(
        `INSERT INTO role_permissions (role_id, permission_key)
         SELECT id, 'terms.recommend' FROM roles WHERE key = 'approver'`,
      );
      const a = await joelCase();
      await post(a.id, 'recommendation', 'rina', counterOffer()).expect(200);
      const res = await post(a.id, 'approval', 'rina', {
        action: 'approve',
      }).expect(403);
      expect(res.body.code).toBe('maker_checker');
      expect((await read(a.id)).status).toBe('recommended');
    });

    it('Declined by the approver, with a note', async () => {
      const a = await recommended();
      await post(a.id, 'approval', 'rina', { action: 'decline' }).expect(400);
      const res = await post(a.id, 'approval', 'rina', {
        action: 'decline',
        note: 'Income does not support it',
      }).expect(200);
      const after = res.body as ApplicationDetail;
      expect(after.status).toBe('declined');
      expect(after.history.at(-1)).toMatchObject({
        action: 'approval_declined',
        detail: { note: 'Income does not support it' },
      });
    });

    it('Returned to the officer: the round is kept with its reason, the next is round 2', async () => {
      const a = await joelCase();
      await post(a.id, 'info-requests', 'paolo', {
        items: ['bank_statements_3m'],
      }).expect(200);
      await post(a.id, 'recommendation', 'paolo', counterOffer()).expect(200);
      await post(a.id, 'approval', 'rina', {
        action: 'return',
        note: 'Check the employer',
      }).expect(200);
      const back = await read(a.id);
      expect(back.status).toBe('referred');
      // Nothing resets on a return: the history keeps every entry, and the document still
      // waiting stays waiting.
      expect(back.history.map((e) => e.action)).toEqual([
        'submitted',
        'decided',
        'info_requested',
        'recommended',
        'approval_returned',
      ]);
      expect(back.infoRequests).toEqual([
        expect.objectContaining({
          item: 'bank_statements_3m',
          receivedAt: null,
        }),
      ]);
      expect(back.history.at(-1)).toMatchObject({
        action: 'approval_returned',
        detail: { note: 'Check the employer', round: 1 },
      });
      // The returned round is still there, with who returned it and why.
      expect(back.recommendations).toEqual([
        expect.objectContaining({
          round: 1,
          amount: '120000.00',
          decision: 'returned',
          decidedBy: expect.objectContaining({ name: 'Rina Aquino' }),
          decisionNote: 'Check the employer',
        }),
      ]);

      const again = (
        await post(
          a.id,
          'recommendation',
          'paolo',
          counterOffer({ amount: '100000.00' }),
        ).expect(200)
      ).body as ApplicationDetail;
      expect(again.recommendation).toMatchObject({
        round: 2,
        amount: '100000.00',
        decision: null,
      });
      expect(
        again.recommendations.map((r) => [r.round, r.amount, r.decision]),
      ).toEqual([
        [1, '120000.00', 'returned'],
        [2, '100000.00', null],
      ]);
      const rows = await db.query<{ n: string }[]>(
        'SELECT count(*) AS n FROM recommendations WHERE application_id = $1',
        [a.id],
      );
      expect(Number(rows[0].n)).toBe(2);

      // Approving acts on round 2 only; round 1 keeps its return.
      await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(200);
      const approved = await read(a.id);
      expect(approved.recommendations.map((r) => r.decision)).toEqual([
        'returned',
        'approved',
      ]);
      expect(approved.agreement?.disclosure.amount).toBe('100000.00');
    });

    it('Refused approver: Paolo has no application.approve', async () => {
      const a = await recommended();
      expect(
        (
          await post(a.id, 'approval', 'paolo', { action: 'approve' }).expect(
            403,
          )
        ).body.code,
      ).toBe('forbidden');
    });

    it('answers 409 not_approvable for a case not awaiting approval', async () => {
      const a = await joelCase();
      expect(
        (
          await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(
            409,
          )
        ).body.code,
      ).toBe('not_approvable');
    });
  });

  describe('approved terms flow on', () => {
    it('F2 disclosure from the approved counter-offer, not the requested ₱200,000', async () => {
      const disclosure = {
        amount: '120000.00',
        tenorMonths: 36,
        rate: '1.60',
        monthlyPayment: '5253.33',
        totalRepayable: '189119.88',
        totalInterest: '69119.88',
        termsVersion: 'v3.2',
      };
      // Signed automatically on approval: the agreement holds the approved terms.
      const a = await recommended();
      const signedCase = (
        await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(200)
      ).body as ApplicationDetail;
      expect(signedCase.agreement?.disclosure).toEqual(disclosure);
      // With e-signature down, the approved case still offers those terms to sign.
      const b = await recommended();
      registry.setMode('eSignature', 'outage');
      const waiting = (
        await post(b.id, 'approval', 'rina', { action: 'approve' }).expect(200)
      ).body as ApplicationDetail;
      expect(waiting.status).toBe('approved');
      expect(waiting.offer).toEqual(disclosure);
    });

    it('F2 booked with the approved terms', async () => {
      const a = await recommended();
      await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(200);
      await post(a.id, 'booking', 'marco', {
        disbursementAccount: '001234567890',
      }).expect(200);
      const booked = (await post(a.id, 'booking/release', 'lara').expect(200))
        .body as ApplicationDetail;
      expect(booked.status).toBe('booked');
      expect([...core.accounts.values()]).toEqual([
        expect.objectContaining({
          customerId: joel.id,
          amount: '120000.00',
          tenorMonths: 36,
          rate: '1.60',
          monthlyPayment: '5253.33',
        }),
      ]);
      expect([...core.disbursements.values()]).toEqual([
        expect.objectContaining({ amount: '120000.00' }),
      ]);
    });
  });

  describe('history, lists and counts', () => {
    it('Referral history: requested, received, recommended, approved, in order', async () => {
      const a = await joelCase();
      await post(a.id, 'info-requests', 'paolo', {
        items: ['bank_statements_3m'],
      }).expect(200);
      await post(a.id, 'info-received', 'paolo', {
        items: ['bank_statements_3m'],
        verifiedMonthlyIncome: '60000',
      }).expect(200);
      await post(a.id, 'recommendation', 'paolo', counterOffer()).expect(200);
      await post(a.id, 'approval', 'rina', { action: 'approve' }).expect(200);
      const after = await read(a.id);
      expect(
        after.history.map((e) => [e.action, e.actor?.name ?? null]),
      ).toEqual([
        ['submitted', 'Paolo Tan'],
        ['decided', null],
        ['info_requested', 'Paolo Tan'],
        ['info_received', 'Paolo Tan'],
        ['recommended', 'Paolo Tan'],
        ['approval_approved', 'Rina Aquino'],
        ['sent_for_signature', null],
        ['signed', null],
      ]);
      expect(after.history[4]).toMatchObject({
        detail: { outcome: 'counter_offer', reasonCode: 'CO_THIN_FILE_LIMIT' },
      });
    });

    it('lists referred and recommended cases with the recommendation summary', async () => {
      await joelCase();
      const rec = await recommended();
      const res = await http()
        .get('/applications?status=recommended')
        .set(as('rina'))
        .expect(200);
      expect(res.body).toEqual([
        expect.objectContaining({
          id: rec.id,
          status: 'recommended',
          recommendation: {
            outcome: 'counter_offer',
            amount: '120000.00',
            by: 'Paolo Tan',
          },
        }),
      ]);
      const referred = await http()
        .get('/applications?status=referred')
        .set(as('paolo'))
        .expect(200);
      expect((referred.body as unknown[]).length).toBe(1);
    });

    it('Review and approval counts follow who acts next', async () => {
      await joelCase();
      await recommended();
      const counts = async (who: Who) =>
        (await http().get('/applications/next-steps').set(as(who)).expect(200))
          .body as { workQueues: number; approvals: number };
      expect(await counts('paolo')).toMatchObject({
        workQueues: 1,
        approvals: 0,
      });
      expect(await counts('rina')).toMatchObject({
        workQueues: 0,
        approvals: 1,
      });
      expect(await counts('ben')).toMatchObject({
        workQueues: 0,
        approvals: 0,
      });
    });
  });
});
