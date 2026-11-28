import type { Change, ChangeImpactResult, Dependency } from "../../domain/types.js";
import type { RiskLevel } from "../../domain/risk.js";
import type {
  CounterfactualScenario,
  FrontierOutcome,
  ImpactDelta,
  ScenarioOperation,
  UncertaintyReason,
} from "../uncertainty/types.js";
import type {
  LatencyStatistics,
  ReconciliationStatus,
  StatusObservationCounts,
} from "../telemetry/types.js";

export interface ProofTelemetryEvidence {
  readonly found: boolean;
  readonly status: ReconciliationStatus | null;
  readonly observationCount: number;
  readonly observationIds: readonly string[];
  readonly totalReportedCalls: number;
  readonly statusObservationCounts: StatusObservationCounts;
  readonly latencyMs: LatencyStatistics;
  readonly firstObservedAt: string | null;
  readonly lastObservedAt: string | null;
}

export interface ProofAffectedEvidence {
  readonly componentId: string;
  readonly risk: RiskLevel;
  readonly hopCount: number;
  readonly componentIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly dependencies: readonly Dependency[];
  readonly telemetry: readonly ProofTelemetryEvidence[];
}

export interface ProofUncertaintyEvidence {
  readonly edgeId: string;
  readonly providerId: string;
  readonly consumerId: string;
  readonly uncertaintyReasons: readonly UncertaintyReason[];
  readonly officialRisk: "Uncertain";
  readonly relevant: boolean;
  readonly outcome: FrontierOutcome;
  readonly differenceCount: number;
  readonly telemetry: ProofTelemetryEvidence;
}

export interface ProofTelemetryPair {
  readonly consumerId: string;
  readonly providerId: string;
  readonly status: ReconciliationStatus;
  readonly edgeIds: readonly string[];
  readonly observationCount: number;
  readonly observationIds: readonly string[];
}

export interface ChangeProofEvidence {
  readonly baselineAffected: readonly ProofAffectedEvidence[];
  readonly counterfactualAffected: readonly ProofAffectedEvidence[] | null;
  readonly uncertainty: {
    readonly totalUncertain: number;
    readonly relevantCount: number;
    readonly entries: readonly ProofUncertaintyEvidence[];
  };
  readonly telemetry: {
    readonly declaredNotObserved: readonly ProofTelemetryPair[];
    readonly observedNotDeclared: readonly ProofTelemetryPair[];
  };
}

export type RecommendationCategory =
  | "CONTRACT_COMPATIBILITY"
  | "OPTIONAL_DEPENDENCY_FALLBACK"
  | "DEPENDENCY_CLARIFICATION"
  | "OBSERVATION_WINDOW"
  | "UNDECLARED_INTERACTION"
  | "CONTRACT_RECLASSIFICATION"
  | "DEPENDENCY_EXCLUSION";

export type RecommendationPriority = "HIGH" | "MEDIUM" | "LOW";

export interface EngineeringRecommendation {
  readonly recommendationId: string;
  readonly category: RecommendationCategory;
  readonly priority: RecommendationPriority;
  readonly rationale: string;
  readonly componentIds: readonly string[];
  readonly edgeIds: readonly string[];
  readonly evidenceIds: readonly string[];
}

export interface ChangeProofProvenance {
  readonly datasetFingerprint: string;
  readonly rulesFingerprint: string;
  readonly scenarioFingerprint: string | null;
  readonly analysisFingerprint: string;
}

export interface ChangeProofDisclaimers {
  readonly simulatedRiskExposure: true;
  readonly realOutagePrediction: false;
  readonly scenarioAssumptionsAreFacts: false;
  readonly automaticDeploymentApproval: false;
}

export interface ChangeProof {
  readonly schemaVersion: string;
  readonly proofType: "BASELINE" | "HYPOTHETICAL";
  readonly change: Change;
  readonly provenance: ChangeProofProvenance;
  readonly baseline: ChangeImpactResult;
  readonly counterfactual: ChangeImpactResult | null;
  readonly delta: ImpactDelta | null;
  readonly assumptions: readonly ScenarioOperation[];
  readonly evidence: ChangeProofEvidence;
  readonly recommendations: readonly EngineeringRecommendation[];
  readonly limitations: readonly string[];
  readonly disclaimers: ChangeProofDisclaimers;
}

export interface ChangeProofOptions {
  readonly scenario?: CounterfactualScenario;
}
