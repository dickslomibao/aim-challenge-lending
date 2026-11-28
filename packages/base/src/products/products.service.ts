import { Inject, Injectable, Logger } from "@nestjs/common";
import { problems } from "@whitebank/core";
import {
  CORE_PRODUCT_CATALOG,
  CoreUnavailableError,
  type CoreProductCatalog,
} from "@whitebank/contracts";
import { DataSource } from "typeorm";

export const RISK_GRADES = ["A", "B", "C", "D", "E"] as const;
export type RiskGrade = (typeof RISK_GRADES)[number];

/** A published product as the API returns it. Amounts and rates are decimal strings. */
export type ProductView = {
  code: string;
  name: string;
  coreProduct: { code: string; name: string | null };
  /** False when the core catalogue did not answer; the product is still returned. */
  coreAvailable: boolean;
  secured: boolean;
  minAmount: string;
  maxAmount: string;
  /** Above this amount an auto-approve score is referred instead. Decimal string. */
  autoApproveMaxAmount: string;
  minTenorMonths: number;
  maxTenorMonths: number;
  channels: string[];
  /** Monthly add-on rate in percent per risk grade, e.g. "1.60". A grade may be missing. */
  rates: Partial<Record<RiskGrade, string>>;
  status: "published";
  version: number;
  effectiveFrom: string;
};

type Row = {
  code: string;
  name: string;
  core_product_code: string;
  secured: boolean;
  min_amount: string;
  max_amount: string;
  auto_approve_max_amount: string;
  min_tenor_months: number;
  max_tenor_months: number;
  channels: string[];
  version: number;
  effective_from: Date;
  rates: Partial<Record<RiskGrade, string>> | null;
};

/** Product codes as the database stores them (migration CHECK): 2 to 6 capital letters. */
export const PRODUCT_CODE = /^[A-Z]{2,6}$/;

/** How long a product read waits for the core catalogue, in ms (`CORE_TIMEOUT_MS`, default 3000). */
export function readCoreTimeoutMs(raw = process.env.CORE_TIMEOUT_MS): number {
  const ms = Number(raw);
  return Number.isInteger(ms) && ms > 0 ? ms : 3000;
}

/** Resolves like `work`, or rejects with CoreUnavailableError('timeout') after `ms`. */
export async function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new CoreUnavailableError("timeout")), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class ProductsService {
  private readonly log = new Logger(ProductsService.name);
  private readonly coreTimeoutMs = readCoreTimeoutMs();

  constructor(
    private readonly db: DataSource,
    @Inject(CORE_PRODUCT_CATALOG) private readonly core: CoreProductCatalog,
  ) {}

  /** Published products of the caller's bank, in code order. */
  async list(tenantId: string): Promise<ProductView[]> {
    const rows = await this.query(tenantId);
    return Promise.all(rows.map((row) => this.toView(row)));
  }

  /** One published product, or 404 problem details. */
  async get(tenantId: string, code: string): Promise<ProductView> {
    // A code the database cannot hold cannot exist; answer 404 before querying.
    if (!PRODUCT_CODE.test(code)) throw problems.notFound("Product");
    const [row] = await this.query(tenantId, code);
    if (!row) throw problems.notFound("Product");
    return this.toView(row);
  }

  private query(tenantId: string, code?: string): Promise<Row[]> {
    return this.db.query(
      `SELECT p.code, p.name, p.core_product_code, v.secured, v.min_amount, v.max_amount,
              v.auto_approve_max_amount,
              v.min_tenor_months, v.max_tenor_months, v.channels, v.version, v.effective_from,
              (SELECT jsonb_object_agg(r.risk_grade, to_char(r.monthly_add_on_rate, 'FM990.00'))
                 FROM product_rates r WHERE r.product_version_id = v.id) AS rates
         FROM products p
         JOIN product_versions v ON v.product_id = p.id AND v.status = 'published'
        WHERE p.tenant_id = $1 AND ($2::text IS NULL OR p.code = $2)
        ORDER BY p.code`,
      [tenantId, code ?? null],
    );
  }

  private async toView(row: Row): Promise<ProductView> {
    const core = await this.coreName(row.core_product_code);
    return {
      code: row.code,
      name: row.name,
      coreProduct: { code: row.core_product_code, name: core.name },
      coreAvailable: core.available,
      secured: row.secured,
      minAmount: row.min_amount,
      maxAmount: row.max_amount,
      autoApproveMaxAmount: row.auto_approve_max_amount,
      minTenorMonths: row.min_tenor_months,
      maxTenorMonths: row.max_tenor_months,
      channels: row.channels,
      rates: row.rates ?? {},
      status: "published",
      version: row.version,
      effectiveFrom: row.effective_from.toISOString(),
    };
  }

  /**
   * The core product's name. A core failure of any kind (outage, timeout, or an adapter error
   * the port did not translate) never fails the product read.
   */
  private async coreName(code: string): Promise<{ name: string | null; available: boolean }> {
    try {
      // Our own deadline: a core that hangs must not hang the product read.
      const product = await withDeadline(this.core.getProduct(code), this.coreTimeoutMs);
      return { name: product?.name ?? null, available: true };
    } catch (error) {
      const reason =
        error instanceof CoreUnavailableError
          ? error.reason
          : `unexpected error: ${error instanceof Error ? error.message : String(error)}`;
      this.log.warn(`Core catalogue unavailable (${reason}) while reading ${code}.`);
      return { name: null, available: false };
    }
  }
}
