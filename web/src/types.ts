// Wire contracts mirrored from the local AEGIS API (src/app). The authoritative
// domain types live in the backend; this file describes only what the UI consumes.

export type RiskLevel = "High" | "Degraded" | "Uncertain";

export interface Component {
  component_id: string;
  name: string;
  domain: string;
  type: string;
  criticality: string;
  version: string | null;
  owner: string | null;
}

export interface Dependency {
  edge_id: string;
  consumer_id: string;
  provider_id: string;
  contract_type: string | null;
  strength: string | null;
  evidence: string | null;
}

export interface Change {
  change_id: string;
  component_id: string;
  change_type: string;
  description: string;
  urgency: string;
}

export interface TelemetryAggregate {
  observationCount: number;
  observationIds: readonly string[];
  totalReportedCalls: number;
  statusObservationCounts: { OK: number; Retry: number; Timeout: number };
  reportedCallsByStatus: { OK: number; Retry: number; Timeout: number };
  latencyMs: { min: number | null; max: number | null; mean: number | null; median: number | null; p95: number | null };
  firstObservedAt: string | null;
  lastObservedAt: string | null;
}

export interface RelationshipReconciliation extends TelemetryAggregate {
  consumerId: string;
  providerId: string;
  status: "DECLARED_AND_OBSERVED" | "DECLARED_NOT_OBSERVED_IN_SAMPLE" | "OBSERVED_NOT_DECLARED";
  declaredEdges: readonly Dependency[];
}

export interface TelemetryReconciliationReport {
  schemaVersion: string;
  scope: {
    declaredDependencyCount: number;
    declaredUniquePairCount: number;
    telemetryObservationCount: number;
    observedUniquePairCount: number;
  };
  summary: {
    declaredAndObservedPairs: number;
    declaredNotObservedInSamplePairs: number;
    observedNotDeclaredPairs: number;
    totalReconciledPairs: number;
  };
  relationships: readonly RelationshipReconciliation[];
}

export interface ImpactEntry {
  componentId: string;
  risk: RiskLevel;
  hopCount: number;
  componentIds: readonly string[];
  edgeIds: readonly string[];
  pathDependencies: readonly Dependency[];
}

export interface ChangeImpactResult {
  changeId: string;
  root: { componentId: string; risk: "High"; hopCount: 0; componentIds: readonly string[]; edgeIds: readonly string[] };
  impacts: readonly ImpactEntry[];
  summary: { totalAffected: number; high: number; degraded: number; uncertain: number; maxHopCount: number };
  semantics: {
    direction: "provider-to-consumer";
    pathRule: "weakest-edge";
    alternativePathRule: "strongest-path-wins";
    outagePrediction: false;
  };
}

export interface ImpactPath {
  componentId: string;
  risk: RiskLevel;
  hopCount: number;
  componentIds: readonly string[];
  edgeIds: readonly string[];
}

export interface ImpactDelta {
  before: { totalAffected: number; high: number; degraded: number; uncertain: number; maxHopCount: number };
  after: { totalAffected: number; high: number; degraded: number; uncertain: number; maxHopCount: number };
  added: readonly ImpactPath[];
  removed: readonly ImpactPath[];
  riskChanges: readonly { componentId: string; beforeRisk: RiskLevel; afterRisk: RiskLevel }[];
  pathChanges: readonly {
    componentId: string;
    beforeEdgeIds: readonly string[];
    afterEdgeIds: readonly string[];
    beforeComponentIds: readonly string[];
    afterComponentIds: readonly string[];
  }[];
  counts: { added: number; removed: number; changedRisk: number; changedPath: number };
}

export type ScenarioOperation =
  | {
      type: "OVERRIDE_DEPENDENCY";
      edgeId: string;
      assumptionReason: string;
      overrides?: { strength?: string | null; evidence?: string | null; contractType?: string | null };
    }
  | { type: "EXCLUDE_DEPENDENCY"; edgeId: string; assumptionReason: string };

export interface CounterfactualScenario {
  scenarioId: string;
  title: string;
  description: string;
  operations: readonly ScenarioOperation[];
}

export interface CounterfactualResult {
  schemaVersion: string;
  scenarioId: string;
  changeId: string;
  classification: "HYPOTHETICAL";
  baseline: ChangeImpactResult;
  counterfactual: ChangeImpactResult;
  delta: ImpactDelta;
  assumptions: readonly ScenarioOperation[];
}

export interface FrontierTelemetryContext {
  found: boolean;
  status: string | null;
  observationCount: number;
  totalReportedCalls: number;
  latencyMs: { min: number | null; max: number | null; mean: number | null; median: number | null; p95: number | null };
}

export interface FrontierPromotion {
  scenarioId: string;
  counterfactual: ChangeImpactResult;
  delta: ImpactDelta;
}

export interface UncertaintyFrontierEntry {
  dependency: Dependency;
  uncertaintyReasons: readonly string[];
  officialRisk: "Uncertain";
  telemetry: FrontierTelemetryContext;
  relevant: boolean;
  promotion: FrontierPromotion | null;
  outcome: string;
  differenceCount: number;
}

export interface UncertaintyFrontierResult {
  changeId: string;
  baseline: ChangeImpactResult;
  summary: {
    uncertainDependencyCount: number;
    relevantFrontierCount: number;
    outcomeChangingCount: number;
    noChangeToBestResultCount: number;
  };
  frontier: readonly UncertaintyFrontierEntry[];
  disclaimers: Record<string, false>;
}

export interface ProofTelemetryEvidence {
  found: boolean;
  status: string | null;
  observationCount: number;
  totalReportedCalls: number;
  firstObservedAt: string | null;
  lastObservedAt: string | null;
}

export interface ProofAffectedEvidence {
  componentId: string;
  risk: RiskLevel;
  hopCount: number;
  componentIds: readonly string[];
  edgeIds: readonly string[];
  dependencies: readonly Dependency[];
  telemetry: readonly ProofTelemetryEvidence[];
}

export interface EngineeringRecommendation {
  recommendationId: string;
  category: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
  rationale: string;
  componentIds: readonly string[];
  edgeIds: readonly string[];
  evidenceIds: readonly string[];
}

export interface ChangeProof {
  schemaVersion: string;
  proofType: "BASELINE" | "HYPOTHETICAL";
  change: Change;
  provenance: {
    datasetFingerprint: string;
    rulesFingerprint: string;
    scenarioFingerprint: string | null;
    analysisFingerprint: string;
  };
  baseline: ChangeImpactResult;
  counterfactual: ChangeImpactResult | null;
  delta: ImpactDelta | null;
  assumptions: readonly ScenarioOperation[];
  evidence: {
    baselineAffected: readonly ProofAffectedEvidence[];
    counterfactualAffected: readonly ProofAffectedEvidence[] | null;
    uncertainty: {
      totalUncertain: number;
      relevantCount: number;
      entries: readonly {
        edgeId: string;
        providerId: string;
        consumerId: string;
        uncertaintyReasons: readonly string[];
        relevant: boolean;
        outcome: string;
        differenceCount: number;
        telemetry: ProofTelemetryEvidence;
      }[];
    };
    telemetry: {
      declaredNotObserved: readonly { consumerId: string; providerId: string; edgeIds: readonly string[]; observationCount: number }[];
      observedNotDeclared: readonly { consumerId: string; providerId: string; edgeIds: readonly string[]; observationCount: number }[];
    };
  };
  recommendations: readonly EngineeringRecommendation[];
  limitations: readonly string[];
  disclaimers: Record<string, false>;
}

export interface DatasetStatus {
  loaded: boolean;
  sourceName: string | null;
  counts: { components: number; dependencies: number; telemetry: number; changes: number; rules: number } | null;
  validationPassed: boolean;
  rulesPresent: boolean;
  engineAvailable: boolean;
  errors: readonly { code: string; message: string; entity: string; field: string | null; recordId: string | null }[];
}

export interface ImportResult {
  accepted: boolean;
  errors: DatasetStatus["errors"];
  status: DatasetStatus;
}

export interface ChangeSummaryRow {
  changeId: string;
  componentId: string;
  changeType: string;
  description: string;
  urgency: string;
  totalAffected: number;
  high: number;
  degraded: number;
  uncertain: number;
  maxHopCount: number;
}

export interface Overview {
  dataset: { components: number; dependencies: number; uniqueDirectedPairs: number; telemetryObservations: number; changes: number; rules: number };
  reconciliation: { declaredAndObserved: number; declaredNotObservedInSample: number; observedNotDeclared: number };
  cycles: number;
  uncertainDependencies: number;
  riskTotalsAcrossChanges: { high: number; degraded: number; uncertain: number };
  changeSummaries: readonly ChangeSummaryRow[];
  sessionRuns: readonly { id: string; kind: string; target: string; at: string }[];
}

export interface ComponentDetail {
  component: Component;
  providers: readonly { dependency: Dependency; component: Component | null }[];
  consumers: readonly { dependency: Dependency; component: Component | null }[];
  telemetry: readonly RelationshipReconciliation[];
}

export interface DependencyDetail {
  dependencies: readonly Dependency[];
  telemetry: RelationshipReconciliation | null;
}

export interface BenchmarkResult {
  label: string;
  mode: "PRACTICE" | "UNSEEN";
  change: Change;
  result: ChangeImpactResult;
  datasetMutated: false;
}

export interface CustomChangeInput {
  change_id: string;
  component_id: string;
  change_type: string;
  description: string;
  urgency: string;
}
