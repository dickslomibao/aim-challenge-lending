import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { seedAccess, seedProducts, type ProductView } from '@whitebank/base';
import 'dotenv/config';
import request from 'supertest';
import { DataSource } from 'typeorm';

import { SimulatedCoreCatalog } from '../src/adapters/simulated-core-catalog';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { databaseOptions } from '../src/database';

const TEST_URL = process.env.TEST_DATABASE_URL;

describe('Products API (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  let core: SimulatedCoreCatalog;
  const tokens: Record<'leo' | 'paolo' | 'marco', string> = {
    leo: '',
    paolo: '',
    marco: '',
  };
  const http = () => request(app.getHttpServer());
  const as = (who: keyof typeof tokens) => ({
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
    process.env.CORE_TIMEOUT_MS = '100'; // the service's deadline for the core
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    core = app.get(SimulatedCoreCatalog);
  });

  beforeEach(async () => {
    await db.query(
      'TRUNCATE product_rates, product_versions, products, authority_limits, user_roles, role_permissions, permissions, roles, users, tenants CASCADE',
    );
    await seedAccess(db);
    await seedProducts(db);
    core.mode = 'ok';
    for (const [who, email] of [
      ['leo', 'leo.santiago@whitebank.test'],
      ['paolo', 'paolo.tan@whitebank.test'],
      ['marco', 'marco.bautista@whitebank.test'],
    ] as const) {
      const res = await http()
        .post('/auth/login')
        .send({ email, password: '12345678' });
      tokens[who] = res.body.token;
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  it('lists the seeded personal loan with exact amounts and rates', async () => {
    const res = await http().get('/products').set(as('leo')).expect(200);
    const products = res.body as ProductView[];
    expect(products).toHaveLength(1);
    expect(products[0]).toEqual({
      code: 'PL',
      name: 'Personal loan',
      coreProduct: { code: 'CORE-PL-01', name: 'Personal loan core product' },
      coreAvailable: true,
      secured: false,
      minAmount: '20000.00',
      maxAmount: '500000.00',
      autoApproveMaxAmount: '300000.00',
      minTenorMonths: 6,
      maxTenorMonths: 36,
      channels: ['mobile', 'web', 'branch'],
      rates: { A: '1.20', B: '1.40', C: '1.60', D: '1.80', E: '2.00' },
      status: 'published',
      version: 6,
      effectiveFrom: '2026-10-31T16:00:00.000Z',
    });
  });

  it('seeds idempotently', async () => {
    await seedProducts(db);
    await seedAccess(db);
    const [counts] = await db.query<
      { products: number; published: number; rates: number }[]
    >(
      `SELECT (SELECT count(*) FROM products)::int AS products,
              (SELECT count(*) FROM product_versions WHERE status = 'published')::int AS published,
              (SELECT count(*) FROM product_rates)::int AS rates`,
    );
    expect(counts).toEqual({ products: 1, published: 1, rates: 5 });
  });

  it('returns one product by code for the tenant administrator', async () => {
    const one = await http().get('/products/PL').set(as('leo')).expect(200);
    const list = await http().get('/products').set(as('leo')).expect(200);
    // The same terms, rates and core product as the list, field for field.
    expect(one.body).toEqual((list.body as ProductView[])[0]);
    expect(one.body).toMatchObject({
      code: 'PL',
      version: 6,
      coreProduct: { code: 'CORE-PL-01', name: 'Personal loan core product' },
      rates: { A: '1.20', B: '1.40', C: '1.60', D: '1.80', E: '2.00' },
      minAmount: '20000.00',
      maxAmount: '500000.00',
    });
  });

  it('lets a loan officer read the product limits for an application', async () => {
    const res = await http().get('/products/PL').set(as('paolo')).expect(200);
    expect(res.body).toMatchObject({
      minAmount: '20000.00',
      maxAmount: '500000.00',
      minTenorMonths: 6,
      maxTenorMonths: 36,
    });
  });

  it('refuses loan operations without products.view', async () => {
    const res = await http().get('/products').set(as('marco')).expect(403);
    expect(res.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(res.body).toMatchObject({ code: 'forbidden', status: 403 });
    await http().get('/products/PL').set(as('marco')).expect(403);
  });

  it('requires a session', async () => {
    const res = await http().get('/products').expect(401);
    expect(res.body).toMatchObject({ code: 'unauthenticated' });
  });

  it('answers 404 not_found for an unknown code', async () => {
    const res = await http().get('/products/XX').set(as('leo')).expect(404);
    expect(res.body).toMatchObject({
      code: 'not_found',
      detail: 'Product was not found.',
    });
  });

  it('says the core answered but does not know the core product code', async () => {
    await db.query(
      `UPDATE products SET core_product_code = 'CORE-XX-99' WHERE code = 'PL'`,
    );
    const res = await http().get('/products/PL').set(as('leo')).expect(200);
    expect(res.body).toMatchObject({
      coreProduct: { code: 'CORE-XX-99', name: null },
      coreAvailable: true,
    });
  });

  it('answers 404 for codes the database cannot hold, without querying', async () => {
    for (const path of [
      '/products/P%00L',
      '/products/pl',
      '/products/PERSONAL',
    ]) {
      const res = await http().get(path).set(as('leo')).expect(404);
      expect(res.body).toMatchObject({ code: 'not_found' });
    }
  });

  it('still returns products when the core catalogue is down', async () => {
    core.mode = 'outage';
    const res = await http().get('/products/PL').set(as('leo')).expect(200);
    expect(res.body).toMatchObject({
      code: 'PL',
      coreProduct: { code: 'CORE-PL-01', name: null },
      coreAvailable: false,
      minAmount: '20000.00',
    });
  });

  it('still returns products when the core catalogue never answers', async () => {
    core.mode = 'timeout'; // the simulator hangs; the service gives up after CORE_TIMEOUT_MS
    const started = Date.now();
    const res = await http().get('/products').set(as('leo')).expect(200);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(res.body[0]).toMatchObject({
      coreProduct: { name: null },
      coreAvailable: false,
    });
  });

  it('keeps one published version per product (database rule)', async () => {
    await expect(
      db.query(
        `INSERT INTO product_versions (product_id, version, status, min_amount, max_amount,
           min_tenor_months, max_tenor_months, channels)
         SELECT id, 7, 'published', 20000, 500000, 6, 36, ARRAY['web'] FROM products WHERE code = 'PL'`,
      ),
    ).rejects.toThrow(/product_versions_one_published/);
  });

  it('rejects a version whose lowest amount is above its highest (database rule)', async () => {
    await expect(
      db.query(
        `INSERT INTO product_versions (product_id, version, status, min_amount, max_amount,
           min_tenor_months, max_tenor_months, channels)
         SELECT id, 8, 'draft', 600000, 500000, 6, 36, ARRAY['web'] FROM products WHERE code = 'PL'`,
      ),
    ).rejects.toThrow(/product_versions_amount_order/);
  });

  it('scopes products to the caller’s bank', async () => {
    await db.query(
      `INSERT INTO tenants (id, name) VALUES ('00000000-0000-4000-8000-000000000002', 'Other Bank')`,
    );
    await db.query(
      `INSERT INTO products (tenant_id, code, name, core_product_code)
       VALUES ('00000000-0000-4000-8000-000000000002', 'PL', 'Other bank loan', 'CORE-PL-01')`,
    );
    await db.query(
      `INSERT INTO product_versions (product_id, version, status, min_amount, max_amount,
         min_tenor_months, max_tenor_months, channels)
       SELECT id, 1, 'published', 1000, 2000, 1, 2, ARRAY['web'] FROM products
        WHERE tenant_id = '00000000-0000-4000-8000-000000000002'`,
    );
    // Same code in another bank: Leo still sees only WhiteBank's Personal loan.
    const list = await http().get('/products').set(as('leo')).expect(200);
    expect(
      (list.body as ProductView[]).map((p) => [p.code, p.name, p.version]),
    ).toEqual([['PL', 'Personal loan', 6]]);
    const one = await http().get('/products/PL').set(as('leo')).expect(200);
    expect(one.body).toMatchObject({
      name: 'Personal loan',
      minAmount: '20000.00',
    });
  });
});
