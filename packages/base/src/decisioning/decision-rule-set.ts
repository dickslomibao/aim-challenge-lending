import type { EntityManager } from "typeorm";

import type { DecisionRuleSet } from "./decide";

type Querier = Pick<EntityManager, "query">;

/**
 * Loads a rule set (the published one, or a given id for a replay) together with a product
 * version's rates and auto-approve limit, in the shape `decide` takes. Null if none exists.
 */
export async function loadDecisionRuleSet(
  db: Querier,
  args: { tenantId: string; productVersionId: string; ruleSetId?: string },
): Promise<DecisionRuleSet | null> {
  const [set] = await db.query<
    { id: string; version: number; score_base: number; score_min: number; score_max: number }[]
  >(
    `SELECT id, version, score_base, score_min, score_max FROM rule_sets
      WHERE tenant_id = $1 AND ($2::uuid IS NULL AND status = 'published' OR id = $2::uuid)`,
    [args.tenantId, args.ruleSetId ?? null],
  );
  if (!set) return null;

  const [rules, factors, bands, grades, terms] = await Promise.all([
    db.query<
      {
        reason_code: string;
        type: "knockout" | "referral";
        run_order: number;
        kind: string;
        parameters: Record<string, unknown>;
      }[]
    >(
      `SELECT reason_code, type, run_order, kind, parameters FROM policy_rules
        WHERE rule_set_id = $1 ORDER BY run_order`,
      [set.id],
    ),
    db.query<
      { factor: string; condition: Record<string, unknown>; points: number; per_year: boolean }[]
    >(
      `SELECT factor, condition, points, per_year FROM scorecard_factors
        WHERE rule_set_id = $1 ORDER BY line_order`,
      [set.id],
    ),
    db.query<
      {
        outcome: "decline" | "refer" | "autoApprove";
        min_score: number | null;
        max_score: number | null;
      }[]
    >(`SELECT outcome, min_score, max_score FROM score_bands WHERE rule_set_id = $1`, [set.id]),
    db.query<{ grade: string; min_score: number | null; max_score: number | null }[]>(
      `SELECT grade, min_score, max_score FROM risk_grades WHERE rule_set_id = $1 ORDER BY grade`,
      [set.id],
    ),
    db.query<{ auto_approve_max_amount: string; rates: Record<string, string> | null }[]>(
      `SELECT v.auto_approve_max_amount::text AS auto_approve_max_amount,
              (SELECT jsonb_object_agg(r.risk_grade, to_char(r.monthly_add_on_rate, 'FM990.00'))
                 FROM product_rates r WHERE r.product_version_id = v.id) AS rates
         FROM product_versions v WHERE v.id = $1`,
      [args.productVersionId],
    ),
  ]);
  const [version] = terms;
  if (!version) return null;

  return {
    id: set.id,
    version: set.version,
    base: set.score_base,
    min: set.score_min,
    max: set.score_max,
    rules: rules.map((r) => ({
      code: r.reason_code,
      type: r.type,
      order: r.run_order,
      kind: r.kind,
      parameters: r.parameters,
    })),
    factors: factors.map((f) => ({
      factor: f.factor,
      condition: f.condition,
      points: f.points,
      perYear: f.per_year,
    })),
    bands: bands.map((b) => ({ outcome: b.outcome, minScore: b.min_score, maxScore: b.max_score })),
    grades: grades.map((g) => ({ grade: g.grade, minScore: g.min_score, maxScore: g.max_score })),
    rates: version.rates ?? {},
    autoApproveMaxAmount: version.auto_approve_max_amount,
  };
}
