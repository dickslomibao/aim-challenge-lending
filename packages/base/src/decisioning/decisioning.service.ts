import { Injectable } from "@nestjs/common";
import { problems } from "@whitebank/core";
import { DataSource } from "typeorm";

import { UNAVAILABLE_CODES } from "./reason-codes";

type Range = { minScore: number | null; maxScore: number | null };

/** The published rule set and reason codes as the API returns them. */
export type DecisioningConfigView = {
  ruleSet: {
    version: number;
    effectiveFrom: string;
    rules: {
      code: string;
      type: "knockout" | "referral";
      order: number;
      kind: string;
      name: string;
      passesWhen: string;
      sources: string[];
      parameters: Record<string, unknown>;
    }[];
    scorecard: {
      base: number;
      scale: { min: number; max: number };
      factors: {
        key: string;
        name: string;
        sources: string[];
        points: { when: string; points: number; perYear: boolean }[];
      }[];
    };
    bands: ({ outcome: "decline" | "refer" | "autoApprove" } & Range)[];
    grades: ({ grade: string } & Range)[];
  };
  reasonCodes: {
    code: string;
    type: "decline" | "refer" | "override" | "counterOffer";
    staff: string;
    borrower: string;
  }[];
  unavailableCodes: string[];
  /** Published products' auto-approve limits, decimal strings. */
  productLimits: { product: string; amount: string }[];
};

type FactorRow = {
  factor: string;
  factor_name: string;
  sources: string[];
  when_label: string;
  points: number;
  per_year: boolean;
};

@Injectable()
export class DecisioningService {
  constructor(private readonly db: DataSource) {}

  /** The caller's bank's published rule set, or 404 if none is published. */
  async config(tenantId: string): Promise<DecisioningConfigView> {
    const [set] = await this.db.query<
      {
        id: string;
        version: number;
        effective_from: Date;
        score_base: number;
        score_min: number;
        score_max: number;
      }[]
    >(
      `SELECT id, version, effective_from, score_base, score_min, score_max FROM rule_sets
        WHERE tenant_id = $1 AND status = 'published'`,
      [tenantId],
    );
    if (!set) throw problems.notFound("Rule set");

    const [rules, factorRows, bands, grades, reasons, limits] = await Promise.all([
      this.db.query<
        {
          reason_code: string;
          type: "knockout" | "referral";
          run_order: number;
          kind: string;
          name: string;
          passes_when: string;
          sources: string[];
          parameters: Record<string, unknown>;
        }[]
      >(
        `SELECT reason_code, type, run_order, kind, name, passes_when, sources, parameters
           FROM policy_rules WHERE rule_set_id = $1 ORDER BY run_order`,
        [set.id],
      ),
      this.db.query<FactorRow[]>(
        `SELECT factor, factor_name, sources, when_label, points, per_year
           FROM scorecard_factors WHERE rule_set_id = $1 ORDER BY line_order`,
        [set.id],
      ),
      this.db.query<
        {
          outcome: "decline" | "refer" | "autoApprove";
          min_score: number | null;
          max_score: number | null;
        }[]
      >(
        `SELECT outcome, min_score, max_score FROM score_bands WHERE rule_set_id = $1
          ORDER BY min_score NULLS FIRST`,
        [set.id],
      ),
      this.db.query<{ grade: string; min_score: number | null; max_score: number | null }[]>(
        `SELECT grade, min_score, max_score FROM risk_grades WHERE rule_set_id = $1 ORDER BY grade`,
        [set.id],
      ),
      this.db.query<
        {
          code: string;
          type: "decline" | "refer" | "override" | "counterOffer";
          staff_wording: string;
          borrower_wording: string;
        }[]
      >(`SELECT code, type, staff_wording, borrower_wording FROM reason_codes ORDER BY sort_order`),
      this.db.query<{ name: string; amount: string }[]>(
        `SELECT p.name, v.auto_approve_max_amount::text AS amount
           FROM products p JOIN product_versions v ON v.product_id = p.id AND v.status = 'published'
          WHERE p.tenant_id = $1 AND v.auto_approve_max_amount > 0 ORDER BY p.code`,
        [tenantId],
      ),
    ]);

    return {
      ruleSet: {
        version: set.version,
        effectiveFrom: set.effective_from.toISOString(),
        rules: rules.map((r) => ({
          code: r.reason_code,
          type: r.type,
          order: r.run_order,
          kind: r.kind,
          name: r.name,
          passesWhen: r.passes_when,
          sources: r.sources,
          parameters: r.parameters,
        })),
        scorecard: {
          base: set.score_base,
          scale: { min: set.score_min, max: set.score_max },
          factors: groupFactors(factorRows),
        },
        bands: bands.map((b) => ({
          outcome: b.outcome,
          minScore: b.min_score,
          maxScore: b.max_score,
        })),
        grades: grades.map((g) => ({
          grade: g.grade,
          minScore: g.min_score,
          maxScore: g.max_score,
        })),
      },
      reasonCodes: reasons.map((r) => ({
        code: r.code,
        type: r.type,
        staff: r.staff_wording,
        borrower: r.borrower_wording,
      })),
      unavailableCodes: [...UNAVAILABLE_CODES],
      productLimits: limits.map((l) => ({ product: l.name, amount: l.amount })),
    };
  }
}

/** Consecutive rows of one factor become one factor with its point lines, in line order. */
function groupFactors(rows: FactorRow[]): DecisioningConfigView["ruleSet"]["scorecard"]["factors"] {
  const out: DecisioningConfigView["ruleSet"]["scorecard"]["factors"] = [];
  for (const r of rows) {
    let f = out.find((x) => x.key === r.factor);
    if (!f) {
      f = { key: r.factor, name: r.factor_name, sources: r.sources, points: [] };
      out.push(f);
    }
    f.points.push({ when: r.when_label, points: r.points, perYear: r.per_year });
  }
  return out;
}
