import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { seedAccess } from '@whitebank/base';
import 'dotenv/config';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

const TEST_URL = process.env.TEST_DATABASE_URL;
const SECRET = 'e2e-internal-proxy-secret-0123456789abcdef';

describe('Sign-in rate limits (e2e)', () => {
  let app: INestApplication;
  const login = (email: string, headers: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .set(headers)
      .send({ email, password: 'wrong-password' });
  const fromBackoffice = (ip: string) => ({
    'X-Internal-Proxy': SECRET,
    'X-Forwarded-For': ip,
  });

  beforeAll(async () => {
    if (!TEST_URL)
      throw new Error('Set TEST_DATABASE_URL (see apps/api/.env.example).');
    const setup = new DataSource({
      ...databaseOptions(TEST_URL),
      migrationsRun: true,
    });
    await setup.initialize();
    await seedAccess(setup);
    await setup.destroy();

    process.env.DATABASE_URL = TEST_URL;
    process.env.LOGIN_RATE_LIMIT = '2'; // per account + client
    process.env.LOGIN_ACCOUNT_RATE_LIMIT = '4'; // per account, any address
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers 429 too_many_requests after the per-client limit', async () => {
    await login('leo.santiago@whitebank.test').expect(401);
    await login('leo.santiago@whitebank.test').expect(401);
    const res = await login('leo.santiago@whitebank.test').expect(429);
    expect(res.body.code).toBe('too_many_requests');
  });

  it('keeps a separate limit per account, so one user cannot lock out the others', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'rina.aquino@whitebank.test', password: '12345678' })
      .expect(200);
  });

  it('ignores a forged X-Forwarded-For from a direct caller', async () => {
    // No shared secret: the header is ignored, so all three share one bucket.
    await login('paolo.tan@whitebank.test', {
      'X-Forwarded-For': '198.51.100.1',
    }).expect(401);
    await login('paolo.tan@whitebank.test', {
      'X-Forwarded-For': '198.51.100.2',
    }).expect(401);
    await login('paolo.tan@whitebank.test', {
      'X-Forwarded-For': '198.51.100.3',
    }).expect(429);
  });

  it('caps one account across addresses even from the trusted backoffice', async () => {
    // Per-client limit is 2, but the account cap of 4 applies across all addresses.
    await login(
      'ben.ocampo@whitebank.test',
      fromBackoffice('203.0.113.1'),
    ).expect(401);
    await login(
      'ben.ocampo@whitebank.test',
      fromBackoffice('203.0.113.1'),
    ).expect(401);
    await login(
      'ben.ocampo@whitebank.test',
      fromBackoffice('203.0.113.1'),
    ).expect(429); // per client
    await login(
      'ben.ocampo@whitebank.test',
      fromBackoffice('203.0.113.2'),
    ).expect(401); // new client
    await login(
      'ben.ocampo@whitebank.test',
      fromBackoffice('203.0.113.3'),
    ).expect(429); // account cap
  });
});
