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
  marco: 'marco.bautista@whitebank.test',
  lara: 'lara.gomez@whitebank.test',
  rina: 'rina.aquino@whitebank.test',
} as const;
type Who = keyof typeof USERS;
const { maria, joel } = APPLICANT_SEED;
const ACCOUNT = '001234567890';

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

describe('After approval: e-signature and booking (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let registry: SimulatorRegistry;
  let core: SimulatedCoreBooking;
  const tokens: Partial<Record<Who, string>> = {};
  const http = () => request(app.getHttpServer());
  const as = (who: Who) => ({ Authorization: `Bearer ${tokens[who]}` });

  const apply = async (over: Record<string, unknown> = {}) =>
    (
      await http()
        .post('/applications')
        .set(as('paolo'))
        .send(body(over))
        .expect(201)
    ).body as ApplicationDetail;
  const sign = (
    id: string,
    who: Who = 'paolo',
    body: Record<string, unknown> = { channel: 'email' },
  ) => http().post(`/applications/${id}/signature`).set(as(who)).send(body);
  const requestBooking = (
    id: string,
    who: Who = 'marco',
    disbursementAccount: unknown = ACCOUNT,
  ) =>
    http()
      .post(`/applications/${id}/booking`)
      .set(as(who))
      .send({ disbursementAccount });
  const release = (id: string, who: Who = 'lara') =>
    http().post(`/applications/${id}/booking/release`).set(as(who));
  const read = async (id: string) =>
    (await http().get(`/applications/${id}`).set(as('paolo')).expect(200))
      .body as ApplicationDetail;
  const signed = async () => {
    const a = await apply();
    await sign(a.id).expect(200);
    return a;
  };
  const requested = async () => {
    const a = await signed();
    await requestBooking(a.id).expect(200);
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

  describe('disclosure', () => {
    it('F1 disclosure: ₱8,050.00 a month, ₱193,200.00 repayable, ₱43,200.00 interest', async () => {
      const a = await apply();
      expect(a.offer).toEqual({
        amount: '150000.00',
        tenorMonths: 24,
        rate: '1.20',
        monthlyPayment: '8050.00',
        totalRepayable: '193200.00',
        totalInterest: '43200.00',
        termsVersion: 'v3.2',
      });
    });

    it('No disclosure without approval: Joel is referred', async () => {
      const a = await apply({
        applicantId: joel.id,
        amount: '200000.00',
        tenorMonths: 36,
        monthlyIncome: '60000.00',
      });
      expect(a.status).toBe('referred');
      expect(a.offer).toBeNull();
    });
  });

  describe('acceptance and e-signature', () => {
    it('F1 accept and e-sign: signed, with the agreement Maria signed', async () => {
      const a = await apply();
      const res = await sign(a.id).expect(200);
      const signedCase = res.body as ApplicationDetail;
      expect(signedCase.status).toBe('signed');
      expect(signedCase.offer).toBeNull();
      expect(signedCase.agreement).toMatchObject({
        disclosure: a.offer,
        envelopeId: expect.stringMatching(/^ENV-/),
        certificate: expect.stringMatching(/^CERT-/),
        documentHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        sentBy: { name: 'Paolo Tan' },
        channel: 'email',
        sentTo: 'maria.santos@example.test',
        sentAt: expect.any(String),
      });
      // Paolo sent it by email, then Maria (not a staff user) signed it.
      expect(signedCase.history.slice(-2)).toMatchObject([
        {
          action: 'sent_for_signature',
          actor: { name: 'Paolo Tan' },
          detail: { channel: 'email', to: 'maria.santos@example.test' },
        },
        {
          action: 'signed',
          actor: null,
          detail: {
            signerName: 'Maria Santos',
            envelopeId: expect.any(String),
          },
        },
      ]);
      expect(signedCase.history.map((e) => e.action)).toEqual([
        'submitted',
        'decided',
        'sent_for_signature',
        'signed',
      ]);
    });

    it('records the channel: SMS to the mobile, in branch with no address', async () => {
      const bySms = await apply();
      const sms = (
        await sign(bySms.id, 'paolo', { channel: 'sms' }).expect(200)
      ).body as ApplicationDetail;
      expect(sms.agreement).toMatchObject({
        channel: 'sms',
        sentTo: '+63 917 555 0101',
      });
      const inBranch = await apply();
      const branch = (
        await sign(inBranch.id, 'paolo', { channel: 'in_branch' }).expect(200)
      ).body as ApplicationDetail;
      expect(branch.agreement).toMatchObject({
        channel: 'in_branch',
        sentTo: null,
      });
    });

    it('requires a known channel and changes nothing otherwise', async () => {
      const a = await apply();
      const missing = await sign(a.id, 'paolo', {}).expect(400);
      expect(missing.body.errors).toEqual([
        { field: 'channel', code: 'required' },
      ]);
      const bad = await sign(a.id, 'paolo', { channel: 'fax' }).expect(400);
      expect(bad.body.errors).toEqual([
        { field: 'channel', code: 'channel_invalid' },
      ]);
      await db.query(`UPDATE applicants SET email = NULL WHERE id = $1`, [
        maria.id,
      ]);
      const noEmail = await sign(a.id).expect(400);
      expect(noEmail.body.errors).toEqual([
        { field: 'channel', code: 'contact_missing' },
      ]);
      expect((await read(a.id)).status).toBe('approved');
    });

    it('E-signature service down: 503, stays approved, failed attempt recorded', async () => {
      const a = await apply();
      registry.setMode('eSignature', 'outage');
      const res = await sign(a.id).expect(503);
      expect(res.body.code).toBe('esign_unavailable');
      const after = await read(a.id);
      expect(after.status).toBe('approved');
      expect(after.agreement).toBeNull();
      expect(after.history.at(-1)).toMatchObject({
        action: 'signature_failed',
        actor: { name: 'Paolo Tan' },
        detail: { reason: 'outage' },
      });
    });

    it('E-signature timeout also leaves the offer approved', async () => {
      const a = await apply();
      registry.setMode('eSignature', 'timeout');
      expect((await sign(a.id).expect(503)).body.code).toBe(
        'esign_unavailable',
      );
      expect((await read(a.id)).status).toBe('approved');
    });

    it('Not signable: a referred case and an already signed one', async () => {
      const joelCase = await apply({
        applicantId: joel.id,
        amount: '200000.00',
        tenorMonths: 36,
        monthlyIncome: '60000.00',
      });
      expect((await sign(joelCase.id).expect(409)).body.code).toBe(
        'not_signable',
      );
      const a = await signed();
      expect((await sign(a.id).expect(409)).body.code).toBe('not_signable');
      expect(
        Number(
          (
            await db.query<{ n: string }[]>(
              'SELECT count(*) AS n FROM loan_agreements',
            )
          )[0].n,
        ),
      ).toBe(1);
    });

    it('signs once when two sends arrive together: one 200, one 409', async () => {
      const a = await apply();
      const [first, second] = await Promise.all([sign(a.id), sign(a.id)]);
      expect([first.status, second.status].sort()).toEqual([200, 409]);
      expect([first, second].find((r) => r.status === 409)?.body.code).toBe(
        'not_signable',
      );
      const after = await read(a.id);
      expect(after.history.filter((e) => e.action === 'signed')).toHaveLength(
        1,
      );
    });

    it('Refused signer: Marco has no application.create', async () => {
      const a = await apply();
      expect((await sign(a.id, 'marco').expect(403)).body.code).toBe(
        'forbidden',
      );
    });

    it('answers 404 for an unknown application', async () => {
      await sign(randomUUID()).expect(404);
      await sign('nope').expect(404);
    });
  });

  describe('booking with maker-checker', () => {
    it('F1 booked with maker-checker: account opened and ₱150,000.00 disbursed', async () => {
      const a = await signed();
      const req = await requestBooking(a.id).expect(200);
      expect((req.body as ApplicationDetail).status).toBe('booking_requested');
      expect((req.body as ApplicationDetail).booking).toMatchObject({
        status: 'requested',
        disbursementAccount: ACCOUNT,
        requestedBy: { name: 'Marco Bautista' },
        checkedBy: null,
      });

      const res = await release(a.id).expect(200);
      const booked = res.body as ApplicationDetail;
      expect(booked.status).toBe('booked');
      expect(booked.booking).toMatchObject({
        status: 'booked',
        checkedBy: { name: 'Lara Gomez' },
        coreAccountNumber: expect.stringMatching(/^LN-/),
        disbursementReference: expect.stringMatching(/^DSB-/),
        failureReason: null,
      });
      expect([...core.disbursements.values()]).toEqual([
        expect.objectContaining({
          amount: '150000.00',
          toAccount: ACCOUNT,
          accountNumber: booked.booking?.coreAccountNumber,
        }),
      ]);
      expect([...core.accounts.values()]).toEqual([
        expect.objectContaining({
          customerId: maria.id,
          coreProductCode: 'CORE-PL-01',
          amount: '150000.00',
          tenorMonths: 24,
          rate: '1.20',
          monthlyPayment: '8050.00',
        }),
      ]);
      expect(
        booked.history.map((e) => [e.action, e.actor?.name ?? null]),
      ).toEqual([
        ['submitted', 'Paolo Tan'],
        ['decided', null],
        ['sent_for_signature', 'Paolo Tan'],
        ['signed', null],
        ['booking_requested', 'Marco Bautista'],
        ['booked', 'Lara Gomez'],
      ]);
    });

    it('Same person cannot check: 403 maker_checker even with both permissions', async () => {
      await db.query(
        `INSERT INTO role_permissions (role_id, permission_key)
         SELECT id, 'booking.check' FROM roles WHERE key = 'opsMaker'`,
      );
      const a = await requested();
      const res = await release(a.id, 'marco').expect(403);
      expect(res.body.code).toBe('maker_checker');
      expect((await read(a.id)).status).toBe('booking_requested');
      expect(core.accounts.size).toBe(0);
    });

    it('Checklist not met: an unsigned approved case cannot be booked', async () => {
      const a = await apply();
      expect((await requestBooking(a.id).expect(409)).body.code).toBe(
        'not_bookable',
      );
    });

    it('cannot release a booking that was never requested, or one already booked', async () => {
      const a = await signed();
      expect((await release(a.id).expect(409)).body.code).toBe('not_bookable');
      const b = await requested();
      await release(b.id).expect(200);
      expect((await release(b.id).expect(409)).body.code).toBe('not_bookable');
      expect((await requestBooking(b.id).expect(409)).body.code).toBe(
        'not_bookable',
      );
    });

    it('Invalid disbursement account: 400 with account_invalid', async () => {
      const a = await signed();
      const res = await requestBooking(a.id, 'marco', '12-34').expect(400);
      expect(res.body).toMatchObject({
        code: 'validation',
        errors: [{ field: 'disbursementAccount', code: 'account_invalid' }],
      });
      const missing = await requestBooking(a.id, 'marco', '').expect(400);
      expect(missing.body.errors).toEqual([
        { field: 'disbursementAccount', code: 'required' },
      ]);
      expect((await read(a.id)).status).toBe('signed');
    });

    it('refuses the wrong roles: Paolo cannot request, Marco cannot release', async () => {
      const a = await signed();
      await requestBooking(a.id, 'paolo').expect(403);
      await requestBooking(a.id).expect(200);
      expect((await release(a.id, 'rina').expect(403)).body.code).toBe(
        'forbidden',
      );
    });
  });

  describe('closing work lists', () => {
    const list = (status: string) =>
      http()
        .get(`/applications?status=${status}`)
        .set(as('marco'))
        .expect(200)
        .then(
          (r) =>
            r.body as { reference: string; status: string; booking: unknown }[],
        );

    it('filters by status and carries the booking summary', async () => {
      const approved = await apply();
      const signedCase = await signed();
      const requestedCase = await requested();
      const bookedCase = await requested();
      await release(bookedCase.id).expect(200);

      const queue = await list('signed,booking_requested');
      expect(queue.map((a) => a.reference)).toEqual([
        requestedCase.reference,
        signedCase.reference,
      ]);
      expect(queue[0].booking).toMatchObject({
        status: 'requested',
        requestedBy: 'Marco Bautista',
        disbursementAccount: ACCOUNT,
      });
      expect(queue[1].booking).toBeNull();

      const disbursed = await list('booked');
      expect(disbursed).toEqual([
        expect.objectContaining({
          reference: bookedCase.reference,
          booking: expect.objectContaining({
            status: 'booked',
            checkedBy: 'Lara Gomez',
            coreAccountNumber: expect.stringMatching(/^LN-/),
            disbursementReference: expect.stringMatching(/^DSB-/),
          }),
        }),
      ]);

      const all = await http()
        .get('/applications')
        .set(as('paolo'))
        .expect(200);
      expect((all.body as unknown[]).length).toBe(4);
      expect(
        (all.body as { reference: string }[]).map((a) => a.reference),
      ).toContain(approved.reference);
    });

    it('lists failed bookings with the reason', async () => {
      const a = await requested();
      registry.setMode('coreBooking', 'outage');
      await release(a.id).expect(503);
      expect(await list('booking_failed')).toEqual([
        expect.objectContaining({
          reference: a.reference,
          booking: expect.objectContaining({
            status: 'failed',
            failureReason: 'outage',
          }),
        }),
      ]);
    });

    it('rejects an unknown status', async () => {
      const res = await http()
        .get('/applications?status=booked,shipped')
        .set(as('marco'))
        .expect(400);
      expect(res.body).toMatchObject({
        code: 'validation',
        errors: [{ field: 'status', code: 'status_invalid' }],
      });
    });
  });

  describe('next-step counts', () => {
    const counts = async (who: Who) =>
      (await http().get('/applications/next-steps').set(as(who)).expect(200))
        .body as {
        applications: number;
        booking: number;
        bookingExceptions: number;
      };

    it('counts only the cases waiting for each person', async () => {
      await apply(); // approved: Paolo sends it
      await signed(); // signed: Marco requests booking
      await requested(); // requested by Marco: Lara checks
      const failed = await requested();
      registry.setMode('coreBooking', 'outage');
      await release(failed.id).expect(503); // failed: Lara retries
      registry.setMode('coreBooking', 'ok');

      expect(await counts('paolo')).toEqual({
        applications: 1,
        booking: 0,
        bookingExceptions: 0,
      });
      // Marco requested two bookings, so only the signed case waits for him.
      expect(await counts('marco')).toEqual({
        applications: 0,
        booking: 1,
        bookingExceptions: 0,
      });
      expect(await counts('lara')).toEqual({
        applications: 0,
        booking: 1,
        bookingExceptions: 1,
      });
      expect(await counts('rina')).toEqual({
        applications: 0,
        booking: 0,
        bookingExceptions: 0,
      });
    });

    it('needs application.view and is not mistaken for an application id', async () => {
      await http().get('/applications/next-steps').expect(401);
      const leo = await http()
        .post('/auth/login')
        .send({ email: 'leo.santiago@whitebank.test', password: '12345678' });
      await http()
        .get('/applications/next-steps')
        .set({ Authorization: `Bearer ${leo.body.token}` })
        .expect(403);
    });
  });

  describe('core failure', () => {
    it('Core timeout then retry: booked with the account core opened first, once', async () => {
      const a = await requested();
      registry.setMode('coreBooking', 'timeout');
      const failed = await release(a.id).expect(503);
      expect(failed.body.code).toBe('core_unavailable');
      const afterFail = await read(a.id);
      expect(afterFail.status).toBe('booking_failed');
      expect(afterFail.booking).toMatchObject({
        status: 'failed',
        failureReason: 'timeout',
      });
      // Core opened the account even though the answer was lost.
      expect(core.accounts.size).toBe(1);
      const opened = [...core.accounts.values()][0].accountNumber;

      registry.setMode('coreBooking', 'ok');
      const res = await release(a.id).expect(200);
      const booked = res.body as ApplicationDetail;
      expect(booked.status).toBe('booked');
      expect(booked.booking?.coreAccountNumber).toBe(opened);
      expect(booked.booking?.failureReason).toBeNull();
      expect(core.accounts.size).toBe(1);
      expect(core.disbursements.size).toBe(1);
      expect(booked.history.map((e) => e.action).slice(-2)).toEqual([
        'booking_failed',
        'booked',
      ]);
    });

    it('records no failure when a concurrent release already booked it', async () => {
      const a = await requested();
      // The other checker's release finished between this one's read and its core call.
      await db.query(
        `UPDATE bookings SET status = 'booked', core_account_number = 'LN-X', disbursement_reference = 'DSB-X', booked_at = now(), checked_by = (SELECT id FROM users WHERE email = $1) WHERE application_id = $2`,
        [USERS.rina, a.id],
      );
      registry.setMode('coreBooking', 'outage');
      await release(a.id).expect(200);
      const after = await read(a.id);
      expect(after.history.map((e) => e.action)).not.toContain(
        'booking_failed',
      );
      expect(after.booking).toMatchObject({
        status: 'booked',
        failureReason: null,
      });
    });

    it('Core outage is visible: booking failed with the reason', async () => {
      const a = await requested();
      registry.setMode('coreBooking', 'outage');
      await release(a.id).expect(503);
      const after = await read(a.id);
      expect(after.status).toBe('booking_failed');
      expect(after.booking).toMatchObject({
        status: 'failed',
        failureReason: 'outage',
        checkedBy: { name: 'Lara Gomez' },
      });
      expect(after.history.at(-1)).toMatchObject({
        action: 'booking_failed',
        detail: { reason: 'outage', step: 'account' },
      });
      expect(core.accounts.size).toBe(0);
    });
  });
});
