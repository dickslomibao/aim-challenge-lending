import Decimal from 'decimal.js';

import { addMonths, buildAddOnSchedule } from './repayment-schedule';

const sum = (rows: { [k: string]: unknown }[], field: string) =>
  rows.reduce((t, r) => t.plus(r[field] as string), new Decimal(0)).toFixed(2);

describe('buildAddOnSchedule', () => {
  it('F1 schedule: 24 × ₱8,050.00 (₱6,250.00 principal + ₱1,800.00 interest), 28 Dec 2026 to 28 Nov 2028', () => {
    const rows = buildAddOnSchedule({
      amount: '150000.00',
      tenorMonths: 24,
      monthlyPayment: '8050.00',
      valueDate: '2026-11-28',
    });
    expect(rows).toHaveLength(24);
    for (const r of rows)
      expect(r).toMatchObject({
        payment: '8050.00',
        principal: '6250.00',
        interest: '1800.00',
      });
    expect(rows[0].dueDate).toBe('2026-12-28');
    expect(rows[23]).toMatchObject({
      number: 24,
      dueDate: '2028-11-28',
      balance: '0.00',
    });
    expect(sum(rows, 'payment')).toBe('193200.00');
    expect(sum(rows, 'interest')).toBe('43200.00');
  });

  it('F2 rounding in the last instalment: payments stay ₱5,253.33, instalment 36 is ₱3,333.45 + ₱1,919.88', () => {
    const rows = buildAddOnSchedule({
      amount: '120000.00',
      tenorMonths: 36,
      monthlyPayment: '5253.33',
      valueDate: '2026-11-29',
    });
    expect(rows.every((r) => r.payment === '5253.33')).toBe(true);
    for (const r of rows.slice(0, 35))
      expect(r).toMatchObject({ principal: '3333.33', interest: '1920.00' });
    expect(rows[35]).toMatchObject({
      principal: '3333.45',
      interest: '1919.88',
      balance: '0.00',
    });
    expect(sum(rows, 'payment')).toBe('189119.88');
    expect(sum(rows, 'principal')).toBe('120000.00');
    expect(sum(rows, 'interest')).toBe('69119.88');
  });

  it('Booked on the 31st: due 28 Feb, 31 Mar and 30 Apr 2027', () => {
    const rows = buildAddOnSchedule({
      amount: '30000.00',
      tenorMonths: 3,
      monthlyPayment: '10360.00',
      valueDate: '2027-01-31',
    });
    expect(rows.map((r) => r.dueDate)).toEqual([
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ]);
  });

  it('adds months across years and leap years', () => {
    expect(addMonths('2027-12-15', 1)).toBe('2028-01-15');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
  });
});
