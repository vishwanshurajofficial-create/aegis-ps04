import type { RiskLevel } from "../../domain/risk.js";
import type {
  ChangeImpactResult,
  ContractType,
  Dependency,
  Evidence,
  Strength,
} from "../../domain/types.js";
import type { LatencyStatistics, ReconciliationStatus } from "../telemetry/index.js";

export type UncertaintyReason =
  | "MISSING_STRENGTH"
  | "MISSING_EVIDENCE"
  | "UNKNOWN_STRENGTH"
  | "INFERRED_EVIDENCE";

export type FrontierOutcome =
  | "CHANGES_AFFECTED_SET"
  | "CHANGES_RISK"
  | "CHANGES_PATH"
  | "NO_CHANGE_TO_BEST_RESULT"
  | "NOT_RELEVANT";

export interface DependencyOverrides {
  readonly strength?: Strength | null;
  readonly evidence?: Evidence | null;
  readonly contractType?: ContractType | null;
}

export interface OverrideDependencyOperation {
  readonly type: "OVERRIDE_DEPENDENCY";
  readonly edgeId: string;
  readonly assumptionReason: string;
  readonly overrides: DependencyOverrides;
}

export interface ExcludeDependencyOperation {
  readonly type: "EXCLUDE_DEPENDENCY";
  readonly edgeId: string;
  readonly assumptionReason: string;
}

export type ScenarioOperation = OverrideDependencyOperation | ExcludeDependencyOperation;

export interface CounterfactualScenario {
  readonly scenarioId: string;
  readonly title: string;
  readonly description: string;
  readonly operations: readonly ScenarioOperation[];
}

export interface FrontierTelemetryContext {
  readonly found: boolean;
  readonly status: ReconciliationStatus | null;
  readonly observationCount: number;
  readonly totalReportedCalls: number;
  readonly latencyMs: LatencyStatistics;
}

export interface FrontierPromotion {
  readonly scenarioId: string;
  readonly assumption: OverrideDependencyOperation;
  readonly counterfactual: ChangeImpactResult;
  readonly delta: ImpactDelta;
}

export interface UncertaintyFrontierEntry {
  readonly dependency: Dependency;
  readonly uncertaintyReasons: readonly UncertaintyReason[];
  readonly officialRisk: "Uncertain";
  readonly telemetry: FrontierTelemetryContext;
  readonly relevant: boolean;
  readonly promotion: FrontierPromotion | null;
  readonly outcome: FrontierOutcome;
  readonly differenceCount: number;
}

export interface UncertaintyFrontierSummary {
  readonly uncertainDependencyCount: number;
  readonly relevantFrontierCount: number;
  readonly outcomeChangingCount: number;
  readonly noChangeToBestResultCount: number;
}

export interface UncertaintyDisclaimers {
  readonly hypothesesAreFacts: false;
  readonly telemetryEstablishesDependency: false;
  readonly realOutagePrediction: false;
}

export interface UncertaintyFrontierResult {
  readonly changeId: string;
  readonly baseline: ChangeImpactResult;
  readonly summary: UncertaintyFrontierSummary;
  readonly frontier: readonly UncertaintyFrontierEntry[];
  readonly disclaimers: UncertaintyDisclaimers;
}

export interface UncertaintyFrontier {
  analyzeChange(changeId: string): UncertaintyFrontierResult;
}

export interface ImpactPath {
  readonly componentId: string;
  readonly risk: RiskLevel;
  readonly hopCount: number;
  readonly componentIds: readonly string[];
  readonly edgeIds: readonly string[];
}

export interface ImpactSnapshot {
  readonly totalAffected: number;
  readonly high: number;
  readonly degraded: number;
  readonly uncertain: number;
  readonly maxHopCount: number;
}

export interface RiskChange {
  readonly componentId: string;
  readonly beforeRisk: ImpactPath["risk"];
  readonly afterRisk: ImpactPath["risk"];
}

export interface PathChange {
  readonly componentId: string;
  readonly beforeEdgeIds: readonly string[];
  readonly afterEdgeIds: readonly string[];
  readonly beforeComponentIds: readonly string[];
  readonly afterComponentIds: readonly string[];
}

export interface ImpactDelta {
  readonly before: ImpactSnapshot;
  readonly after: ImpactSnapshot;
  readonly added: readonly ImpactPath[];
  readonly removed: readonly ImpactPath[];
  readonly riskChanges: readonly RiskChange[];
  readonly pathChanges: readonly PathChange[];
  readonly counts: {
    readonly added: number;
    readonly removed: number;
    readonly changedRisk: number;
    readonly changedPath: number;
  };
  readonly affectedSetChanged: boolean;
  readonly anyRiskChanged: boolean;
  readonly anyPathChanged: boolean;
}

export interface CounterfactualDisclaimers {
  readonly originalDatasetMutated: false;
  readonly officialBenchmarkChanged: false;
  readonly hypothesisIsActualFact: false;
  readonly realOutagePrediction: false;
}

export interface CounterfactualResult {
  readonly schemaVersion: string;
  readonly scenarioId: string;
  readonly changeId: string;
  readonly classification: "HYPOTHETICAL";
  readonly baseline: ChangeImpactResult;
  readonly counterfactual: ChangeImpactResult;
  readonly delta: ImpactDelta;
  readonly assumptions: readonly ScenarioOperation[];
  readonly disclaimers: CounterfactualDisclaimers;
}

export interface CounterfactualEngine {
  evaluate(changeId: string, scenario: CounterfactualScenario): CounterfactualResult;
}
