import { CoreUnavailableError } from '@whitebank/contracts';

import { SimulatedCoreBooking } from './simulated-core-booking';
import { SimulatedESignature } from './simulated-e-signature';

const open = {
  key: 'booking-1',
  customerId: 'maria',
  coreProductCode: 'CORE-PL-01',
  amount: '150000.00',
  tenorMonths: 24,
  rate: '1.20',
  monthlyPayment: '8050.00',
  valueDate: '2026-11-28',
};

const hangs = async (p: Promise<unknown>) =>
  Promise.race([
    p.then(() => 'answered'),
    new Promise((resolve) => setTimeout(() => resolve('still waiting'), 50)),
  ]);

describe('SimulatedESignature', () => {
  it('signs at once and returns the same envelope for the same request key', async () => {
    const esign = new SimulatedESignature();
    esign.mode = 'ok';
    const request = {
      requestKey: 'app-1',
      signerName: 'Maria Santos',
      documentTitle: 'Disclosure',
      documentHash: 'a'.repeat(64),
      delivery: { channel: 'email' as const, to: 'maria.santos@example.test' },
    };
    const first = await esign.requestSignature(request);
    expect(first).toMatchObject({ envelopeId: 'ENV-000001' });
    expect(first.certificate).toContain('aaaaaaaaaaaa');
    await expect(esign.requestSignature(request)).resolves.toEqual(first);
  });

  it('fails at once in outage mode', async () => {
    const esign = new SimulatedESignature();
    esign.mode = 'outage';
    await expect(
      esign.requestSignature({
        requestKey: 'k',
        signerName: 'x',
        documentTitle: 'x',
        documentHash: 'x',
        delivery: { channel: 'in_branch', to: null },
      }),
    ).rejects.toEqual(new CoreUnavailableError('outage'));
  });
});

describe('SimulatedCoreBooking', () => {
  it('returns the first account and disbursement for a repeated key', async () => {
    const core = new SimulatedCoreBooking();
    core.mode = 'ok';
    const a = await core.openLoanAccount(open);
    await expect(core.openLoanAccount(open)).resolves.toEqual(a);
    const pay = {
      key: 'booking-1',
      accountNumber: a.accountNumber,
      amount: '150000.00',
      toAccount: '001234567890',
    };
    const d = await core.disburse(pay);
    await expect(core.disburse(pay)).resolves.toEqual(d);
    expect(core.accounts.size).toBe(1);
    expect(core.disbursements.size).toBe(1);
  });

  it('opens nothing in outage mode', async () => {
    const core = new SimulatedCoreBooking();
    core.mode = 'outage';
    await expect(core.openLoanAccount(open)).rejects.toEqual(
      new CoreUnavailableError('outage'),
    );
    expect(core.accounts.size).toBe(0);
  });

  it('opens the account but never answers in timeout mode; a retry gets the same account', async () => {
    const core = new SimulatedCoreBooking();
    core.mode = 'timeout';
    expect(await hangs(core.openLoanAccount(open))).toBe('still waiting');
    expect(core.accounts.size).toBe(1);
    core.mode = 'ok';
    await expect(core.openLoanAccount(open)).resolves.toEqual({
      accountNumber: 'LN-00000001',
    });
    expect(core.accounts.size).toBe(1);
  });
});

describe('SimulatedCoreBooking seeded responses', () => {
  it('summarises the opened accounts in one row instead of listing each', async () => {
    const core = new SimulatedCoreBooking();
    core.mode = 'ok';
    expect(core.describe()).toContainEqual({
      subject: 'Accounts opened',
      response: 'None yet',
    });
    await core.openLoanAccount(open);
    await core.openLoanAccount({ ...open, key: 'booking-2' });
    await core.openLoanAccount(open);
    const rows = core.describe();
    expect(rows.map((r) => r.subject)).toEqual([
      'Any booking',
      'Accounts opened',
    ]);
    expect(rows[1].response).toBe('2 (latest LN-00000002)');
  });
});

describe('SimulatedCoreBooking schedule', () => {
  it('keeps the schedule of an account it opened, from the first booking day on a retry', async () => {
    const core = new SimulatedCoreBooking();
    core.mode = 'ok';
    const { accountNumber } = await core.openLoanAccount(open);
    // A retried key with a later day keeps the first opening.
    await core.openLoanAccount({ ...open, valueDate: '2026-12-05' });
    const schedule = await core.getSchedule(accountNumber);
    expect(schedule).toHaveLength(24);
    expect(schedule?.[0]).toEqual({
      number: 1,
      dueDate: '2026-12-28',
      payment: '8050.00',
      principal: '6250.00',
      interest: '1800.00',
      balance: '143750.00',
    });
    await expect(core.getSchedule('LN-99999999')).resolves.toBeNull();
  });

  it('fails in outage mode and never answers in timeout mode', async () => {
    const core = new SimulatedCoreBooking();
    core.mode = 'ok';
    const { accountNumber } = await core.openLoanAccount(open);
    core.mode = 'outage';
    await expect(core.getSchedule(accountNumber)).rejects.toBeInstanceOf(
      CoreUnavailableError,
    );
    core.mode = 'timeout';
    expect(await hangs(core.getSchedule(accountNumber))).toBe('still waiting');
  });
});
