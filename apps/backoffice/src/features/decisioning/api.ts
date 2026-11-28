import {
  dataSources,
  type DataSource,
  type DecisioningConfig,
  type Outcome,
  type ReasonType,
  type RuleType,
} from "./types";

/** Shape returned by GET /decisioning/config (packages/base DecisioningConfigView). */
export type DecisioningConfigDto = {
  ruleSet: {
    version: number;
    effectiveFrom: string;
    rules: {
      code: string;
      type: RuleType;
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
    bands: { outcome: Outcome; minScore: number | null; maxScore: number | null }[];
    grades: { grade: string; minScore: number | null; maxScore: number | null }[];
  };
  reasonCodes: { code: string; type: ReasonType; staff: string; borrower: string }[];
  unavailableCodes: string[];
  productLimits: { product: string; amount: string }[];
};

/** One query-key factory for the feature (ADR-002 R3). */
export const decisioningKeys = {
  all: ["decisioning"] as const,
  config: () => [...decisioningKeys.all, "config"] as const,
};

const isSource = (value: string): value is DataSource => dataSources.some((s) => s === value);

/** Unknown data sources from a newer API are dropped rather than shown as raw keys. */
export const toDecisioningConfig = (dto: DecisioningConfigDto): DecisioningConfig => ({
  ruleSet: {
    version: dto.ruleSet.version,
    rules: dto.ruleSet.rules.map((r) => ({
      code: r.code,
      type: r.type,
      order: r.order,
      name: r.name,
      passesWhen: r.passesWhen,
      sources: r.sources.filter(isSource),
    })),
    scorecard: {
      base: dto.ruleSet.scorecard.base,
      scale: dto.ruleSet.scorecard.scale,
      factors: dto.ruleSet.scorecard.factors.map((f) => ({
        key: f.key,
        name: f.name,
        sources: f.sources.filter(isSource),
        points: f.points,
      })),
    },
    bands: dto.ruleSet.bands,
    grades: dto.ruleSet.grades,
  },
  reasonCodes: dto.reasonCodes,
  unavailableCodes: dto.unavailableCodes,
  productLimits: dto.productLimits,
});
