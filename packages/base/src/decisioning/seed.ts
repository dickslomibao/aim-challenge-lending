import type { DataSource } from "typeorm";

import { SEED } from "../access/seed";
import { REASON_CODES } from "./reason-codes";

/** Fixed IDs so tests and links stay stable. */
export const DECISIONING_SEED = { ruleSetV1: "40000000-0000-4000-8000-000000000001" } as const;

type Rule = {
  order: number;
  type: "knockout" | "referral";
  kind: string;
  code: string;
  name: string;
  passesWhen: string;
  sources: string[];
  parameters: Record<string, unknown>;
};

/** Rule set v1 (proposal.md assumptions; structure from the prototype). */
export const RULE_SET_V1 = {
  base: 560,
  min: 450,
  max: 820,
  rules: [
    {
      order: 1,
      type: "knockout",
      kind: "age",
      code: "KO_AGE",
      name: "Age",
      passesWhen: "21 to 65 years old on the application date",
      sources: ["applicant"],
      parameters: { minAge: 21, maxAge: 65 },
    },
    {
      order: 2,
      type: "knockout",
      kind: "sanctions",
      code: "KO_SANCTIONS",
      name: "Sanctions and AML",
      passesWhen: "No sanctions or AML watchlist hit",
      sources: ["kycAml"],
      parameters: {},
    },
    {
      order: 3,
      type: "knockout",
      kind: "default",
      code: "KO_DEFAULT",
      name: "Existing default",
      passesWhen: "No default in the last 12 months",
      sources: ["bureau"],
      parameters: { lookbackMonths: 12 },
    },
    {
      order: 4,
      type: "referral",
      kind: "dti",
      code: "REF_DTI_ABOVE_CAP",
      name: "Debt-to-income",
      passesWhen:
        "Existing monthly debts plus this loan's monthly payment are at most 40% of monthly income (declared until verified)",
      sources: ["applicant", "bureau", "product"],
      parameters: { maxPercent: "40.00" },
    },
    {
      order: 5,
      type: "referral",
      kind: "thinFile",
      code: "REF_THIN_FILE",
      name: "Bureau file",
      passesWhen: "At least 12 months of credit history",
      sources: ["bureau"],
      parameters: { minHistoryMonths: 12 },
    },
    {
      order: 6,
      type: "referral",
      kind: "autoLimit",
      code: "REF_AMOUNT_ABOVE_AUTO",
      name: "Auto-approve limit",
      passesWhen: "Amount within the product's auto-approve limit",
      sources: ["product"],
      parameters: {},
    },
    {
      order: 7,
      type: "referral",
      kind: "identity",
      code: "REF_IDENTITY",
      name: "Identity",
      passesWhen: "Identity verified",
      sources: ["kycAml"],
      parameters: {},
    },
  ] satisfies Rule[],
  factors: [
    [
      "years",
      "Years as a customer",
      ["coreCustomer"],
      "Each full year, up to 8",
      { maxYears: 8 },
      11,
      true,
    ],
    ["bureauFile", "Bureau file", ["bureau"], "Full file", { file: "full" }, 45, false],
    ["bureauFile", "Bureau file", ["bureau"], "Thin file", { file: "thin" }, 5, false],
    ["bureauFile", "Bureau file", ["bureau"], "No file", { file: "none" }, -10, false],
    [
      "dti",
      "Debt-to-income (at the product's highest rate)",
      ["applicant", "bureau", "product"],
      "Below 25%",
      { below: "25.00" },
      45,
      false,
    ],
    [
      "dti",
      "Debt-to-income (at the product's highest rate)",
      ["applicant", "bureau", "product"],
      "25% to below 35%",
      { below: "35.00" },
      25,
      false,
    ],
    [
      "dti",
      "Debt-to-income (at the product's highest rate)",
      ["applicant", "bureau", "product"],
      "35% to below 45%",
      { below: "45.00" },
      0,
      false,
    ],
    [
      "dti",
      "Debt-to-income (at the product's highest rate)",
      ["applicant", "bureau", "product"],
      "45% or more",
      {},
      -35,
      false,
    ],
    [
      "salaryInflows",
      "Regular salary inflows",
      ["coreCustomer"],
      "Salary credited every month for the last 6 months",
      { months: 6 },
      30,
      false,
    ],
    [
      "missedPayment",
      "Recent missed payment",
      ["bureau"],
      "A missed payment in the last 12 months",
      { lookbackMonths: 12 },
      -40,
      false,
    ],
  ] as const,
  bands: [
    ["decline", null, 599],
    ["refer", 600, 699],
    ["autoApprove", 700, null],
  ] as const,
  grades: [
    ["A", 740, null],
    ["B", 700, 739],
    ["C", 600, 699],
    ["D", 560, 599],
    ["E", null, 559],
  ] as const,
};

/**
 * Reason codes (catalog text refreshed, like permissions) and rule set v1 (inserted once, never
 * overwritten). Idempotent. Run after `seedAccess`, which creates the tenant and publisher.
 */
export async function seedDecisioning(db: DataSource): Promise<void> {
  await db.transaction(async (q) => {
    for (const [i, r] of REASON_CODES.entries()) {
      await q.query(
        `INSERT INTO reason_codes (code, type, staff_wording, borrower_wording, sort_order)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (code) DO UPDATE SET type = EXCLUDED.type, staff_wording = EXCLUDED.staff_wording,
           borrower_wording = EXCLUDED.borrower_wording, sort_order = EXCLUDED.sort_order`,
        [r.code, r.type, r.staff, r.borrower, i + 1],
      );
    }

    const v1 = DECISIONING_SEED.ruleSetV1;
    const s = RULE_SET_V1;
    await q.query(
      `INSERT INTO rule_sets (id, tenant_id, version, status, score_base, score_min, score_max,
         effective_from, published_by)
       VALUES ($1, $2, 1, 'published', $3, $4, $5, '2026-11-01T00:00:00+08:00', $6)
       ON CONFLICT (id) DO NOTHING`,
      [v1, SEED.tenant, s.base, s.min, s.max, SEED.users.leo],
    );
    for (const r of s.rules) {
      await q.query(
        `INSERT INTO policy_rules (rule_set_id, type, run_order, kind, reason_code, name, passes_when,
           sources, parameters)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (rule_set_id, run_order) DO NOTHING`,
        [
          v1,
          r.type,
          r.order,
          r.kind,
          r.code,
          r.name,
          r.passesWhen,
          r.sources,
          JSON.stringify(r.parameters),
        ],
      );
    }
    for (const [
      i,
      [factor, name, sources, when, condition, points, perYear],
    ] of s.factors.entries()) {
      await q.query(
        `INSERT INTO scorecard_factors (rule_set_id, line_order, factor, factor_name, sources,
           when_label, condition, points, per_year)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (rule_set_id, line_order) DO NOTHING`,
        [v1, i + 1, factor, name, [...sources], when, JSON.stringify(condition), points, perYear],
      );
    }
    for (const [outcome, min, max] of s.bands) {
      await q.query(
        `INSERT INTO score_bands (rule_set_id, outcome, min_score, max_score) VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [v1, outcome, min, max],
      );
    }
    for (const [grade, min, max] of s.grades) {
      await q.query(
        `INSERT INTO risk_grades (rule_set_id, grade, min_score, max_score) VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [v1, grade, min, max],
      );
    }
  });
}
