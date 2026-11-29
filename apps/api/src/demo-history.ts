import 'reflect-metadata';
import 'dotenv/config';
import { APPLICANT_SEED } from '@whitebank/base';
import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { configureApp } from './configure-app';
import dataSource from './data-source';

/**
 * `pnpm db:demo-history`: about forty synthetic applications spread over the last 60 days, so the
 * Dashboard trend, growth labels and funnel have history to show. It drives the running API as the
 * seeded staff (so every case is complete: decision, recommendation, approval, e-signature,
 * booking, history and audit events), then moves each case's own timestamps back in time.
 * Audit events keep their real times (the audit log is append-only). Runs once: it stops if demo
 * history already exists. Uses the running API (API_URL, default http://localhost:3000) when it
 * answers; otherwise it starts the API inside this process on a free port and stops it at the end.
 * It stops before adding anything if a simulated service is not working.
 */
let API = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
const PASSWORD = process.env.DEFAULT_USER_PASSWORD ?? '12345678';
const PURPOSE = 'Demo history';
const STAFF = {
  paolo: 'paolo.tan@whitebank.test',
  rina: 'rina.aquino@whitebank.test',
  marco: 'marco.bautista@whitebank.test',
  lara: 'lara.gomez@whitebank.test',
  leo: 'leo.santiago@whitebank.test',
} as const;
type Who = keyof typeof STAFF;

type Scenario =
  | 'maria-booked'
  | 'maria-signed'
  | 'maria-requested'
  | 'joel-counter-booked'
  | 'joel-approve-signed'
  | 'joel-recommended'
  | 'joel-referred'
  | 'joel-decline'
  | 'rosa-declined';
const CYCLE: Scenario[] = [
  'maria-booked',
  'joel-counter-booked',
  'maria-booked',
  'rosa-declined',
  'maria-signed',
  'joel-approve-signed',
  'maria-booked',
  'joel-decline',
  'maria-requested',
  'joel-referred',
  'maria-booked',
  'joel-recommended',
];
const COUNT = 42;

const tokens: Partial<Record<Who, string>> = {};

async function call(who: Who, method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${tokens[who]}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok)
    throw new Error(
      `${method} ${path} as ${who}: ${res.status} ${await res.text()}`,
    );
  return res.json() as Promise<{ id: string; status: string }>;
}

async function signIn(who: Who) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: STAFF[who], password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Sign-in as ${who} failed: ${res.status}`);
  tokens[who] = ((await res.json()) as { token: string }).token;
}

const apply = (
  applicantId: string,
  amount: string,
  tenorMonths: number,
  income: string,
) =>
  call('paolo', 'POST', '/applications', {
    submitKey: randomUUID(),
    applicantId,
    productCode: 'PL',
    amount,
    tenorMonths,
    purpose: PURPOSE,
    monthlyIncome: income,
    consents: { creditCheck: true, dataProcessing: true, terms: true },
  });

const book = async (id: string, release = true) => {
  await call('marco', 'POST', `/applications/${id}/booking`, {});
  if (release)
    await call('lara', 'POST', `/applications/${id}/booking/release`);
};

const recommend = (
  id: string,
  outcome: 'approve' | 'counter_offer' | 'decline',
) =>
  call(
    'paolo',
    'POST',
    `/applications/${id}/recommendation`,
    {
      approve: {
        outcome,
        reasonCode: 'OVR_INCOME_VERIFIED',
        note: 'Income verified from payslips.',
      },
      counter_offer: {
        outcome,
        amount: '120000.00',
        tenorMonths: 36,
        reasonCode: 'CO_THIN_FILE_LIMIT',
        note: 'Thin file: lower amount while the credit history grows.',
      },
      decline: {
        outcome,
        reasonCode: 'SC_LOW_SCORE',
        note: 'Score too low for the amount.',
      },
    }[outcome],
  );

const decide = (id: string, action: 'approve' | 'decline') =>
  call(
    'rina',
    'POST',
    `/applications/${id}/approval`,
    action === 'approve'
      ? { action }
      : { action, note: 'Declined as recommended.' },
  );

/**
 * Brings a fresh application to signed: an auto-approved one already is; a referred one (Maria
 * is referred once her earlier demo loans push her debt-to-income above the cap) goes through an
 * approve recommendation and Rina's approval first.
 */
async function toSigned(a: { id: string; status: string }) {
  if (a.status === 'referred') {
    await recommend(a.id, 'approve');
    await decide(a.id, 'approve');
  }
}

/** Runs one scenario and returns the application id. */
async function run(scenario: Scenario, k: number): Promise<string> {
  const { maria, joel, rosa } = APPLICANT_SEED;
  const mariaAmount = `${80_000 + (k % 9) * 25_000}.00`; // ₱80,000-₱280,000: auto-approve range
  const mariaTenor = [12, 18, 24, 36][k % 4];
  switch (scenario) {
    case 'maria-booked':
    case 'maria-signed':
    case 'maria-requested': {
      const a = await apply(maria.id, mariaAmount, mariaTenor, '78000.00');
      await toSigned(a);
      if (scenario === 'maria-booked') await book(a.id);
      if (scenario === 'maria-requested') await book(a.id, false);
      return a.id;
    }
    case 'rosa-declined':
      return (await apply(rosa.id, '50000.00', 12, '40000.00')).id;
    default: {
      const a = await apply(joel.id, '200000.00', 36, '60000.00');
      if (scenario === 'joel-referred') return a.id;
      if (scenario === 'joel-counter-booked') {
        await recommend(a.id, 'counter_offer');
        await decide(a.id, 'approve');
        await book(a.id);
      } else if (scenario === 'joel-approve-signed') {
        await recommend(a.id, 'approve');
        await decide(a.id, 'approve');
      } else if (scenario === 'joel-decline') {
        await recommend(a.id, 'decline');
        await decide(a.id, 'decline');
      } else await recommend(a.id, 'counter_offer'); // left awaiting approval
      return a.id;
    }
  }
}

/** Moves every timestamp of one application's own rows back by `days` (not the audit log). */
async function backdate(
  id: string,
  days: number,
  columns: { table: string; column: string }[],
) {
  const shift = `${days} days`;
  for (const { table, column } of columns) {
    const key = table === 'applications' ? 'id' : 'application_id';
    await dataSource.query(
      `UPDATE "${table}" SET "${column}" = "${column}" - $2::interval WHERE "${key}" = $1`,
      [id, shift],
    );
  }
}

/** Whether something answers at the API address (any HTTP status counts). */
async function reachable(url: string): Promise<boolean> {
  try {
    await fetch(`${url}/me`);
    return true;
  } catch {
    return false;
  }
}

/** No API running: start one in this process on a free port (closed when the script ends). */
async function startApi(): Promise<INestApplication> {
  process.env.LOGIN_RATE_LIMIT ??= '1000';
  process.env.LOGIN_ACCOUNT_RATE_LIMIT ??= '1000';
  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  API = await app.getUrl();
  console.log(
    `No API at the default address; started one for this run at ${API}.`,
  );
  return app;
}

/** Every simulated service must be working, or the cases would not reach their outcomes. */
async function checkSimulators() {
  const res = await fetch(`${API}/simulated-services`, {
    headers: { authorization: `Bearer ${tokens.leo}` },
  });
  if (!res.ok)
    throw new Error(`Could not read the simulated services: ${res.status}`);
  const off = ((await res.json()) as { key: string; mode: string }[]).filter(
    (s) => s.mode !== 'ok',
  );
  if (off.length)
    throw new Error(
      `Switch these simulated services back to Working first (Configuration › Simulated services): ${off
        .map((s) => `${s.key} (${s.mode})`)
        .join(', ')}.`,
    );
}

async function main() {
  await dataSource.initialize();
  let app: INestApplication | null = null;
  try {
    const [existing] = await dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM applications WHERE purpose = $1`,
      [PURPOSE],
    );
    if (existing.n > 0) {
      console.log(
        `Demo history already exists (${existing.n} applications); nothing to do.`,
      );
      return;
    }
    // Every timestamp column of the lending tables tied to an application, except the audit log.
    const columns = await dataSource.query<{ table: string; column: string }[]>(
      `SELECT c.table_name AS "table", c.column_name AS "column"
         FROM information_schema.columns c
        WHERE c.table_schema = 'public' AND c.data_type = 'timestamp with time zone'
          AND c.table_name <> 'audit_events'
          AND (c.table_name = 'applications' OR EXISTS (
                SELECT 1 FROM information_schema.columns k
                 WHERE k.table_schema = 'public' AND k.table_name = c.table_name
                   AND k.column_name = 'application_id'))`,
    );
    if (!(await reachable(API))) app = await startApi();
    for (const who of Object.keys(STAFF) as Who[]) await signIn(who);
    await checkSimulators();
    for (let k = 0; k < COUNT; k++) {
      // More recent days get more applications, so the last 30 days grow on the 30 before.
      const days = 1 + Math.round(58 * (k / (COUNT - 1)) ** 1.4);
      const id = await run(CYCLE[k % CYCLE.length], k);
      await backdate(id, days, columns);
    }
    console.log(`Added ${COUNT} demo applications over the last 60 days.`);
  } finally {
    await app?.close();
    await dataSource.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
