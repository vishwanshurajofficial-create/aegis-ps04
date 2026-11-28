import { AegisError } from "../../domain/errors.js";
import type { ChangeImpactResult, Dataset, Dependency, ImpactEntry } from "../../domain/types.js";
import type { RiskLevel } from "../../domain/risk.js";
import { createCounterfactualEngine } from "../uncertainty/counterfactual-engine.js";
import { analyzeUncertaintyFrontier } from "../uncertainty/frontier-analysis.js";
import { validateScenario } from "../uncertainty/scenario-validation.js";
import type {
  ScenarioOperation,
  UncertaintyFrontierEntry,
  UncertaintyFrontierResult,
} from "../uncertainty/types.js";
import {
  reconcileTelemetry,
} from "../telemetry/reconcile.js";
import type { RelationshipReconciliation } from "../telemetry/types.js";
import {
  fingerprintAnalysis,
  fingerprintDataset,
  fingerprintRules,
  fingerprintScenario,
} from "./fingerprint.js";
import type {
  ChangeProof,
  ChangeProofEvidence,
  ChangeProofOptions,
  EngineeringRecommendation,
  ProofAffectedEvidence,
  ProofTelemetryEvidence,
  ProofTelemetryPair,
  ProofUncertaintyEvidence,
  RecommendationCategory,
  RecommendationPriority,
} from "./types.js";

export const CHANGE_PROOF_SCHEMA_VERSION = "1.0";

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort(compareText);
}

function pairKey(consumerId: string, providerId: string): string {
  return consumerId + "\u0000" + providerId;
}

function zeroTelemetry(): ProofTelemetryEvidence {
  return {
    found: false,
    status: null,
    observationCount: 0,
    observationIds: [],
    totalReportedCalls: 0,
    statusObservationCounts: { OK: 0, Retry: 0, Timeout: 0 },
    latencyMs: { min: null, max: null, mean: null, median: null, p95: null },
    firstObservedAt: null,
    lastObservedAt: null,
  };
}

function toTelemetry(relationship: RelationshipReconciliation | undefined): ProofTelemetryEvidence {
  if (relationship === undefined) return zeroTelemetry();
  return {
    found: true,
    status: relationship.status,
    observationCount: relationship.observationCount,
    observationIds: [...relationship.observationIds],
    totalReportedCalls: relationship.totalReportedCalls,
    statusObservationCounts: { ...relationship.statusObservationCounts },
    latencyMs: { ...relationship.latencyMs },
    firstObservedAt: relationship.firstObservedAt,
    lastObservedAt: relationship.lastObservedAt,
  };
}

function affectedEvidence(
  impacts: readonly ImpactEntry[],
  dependenciesById: ReadonlyMap<string, Dependency>,
  telemetryByPair: ReadonlyMap<string, RelationshipReconciliation>,
): ProofAffectedEvidence[] {
  return impacts.map((impact) => {
    const dependencies = impact.edgeIds.map((edgeId) => {
      const dependency = dependenciesById.get(edgeId);
      if (dependency === undefined) {
        throw new AegisError("PROOF_EVIDENCE_MISSING", "Proof path " + impact.componentId + " references missing edge " + edgeId, {
          entity: "Dependency",
          field: "edge_id",
          recordId: edgeId,
        });
      }
      return dependency;
    });
    return {
      componentId: impact.componentId,
      risk: impact.risk,
      hopCount: impact.hopCount,
      componentIds: [...impact.componentIds],
      edgeIds: [...impact.edgeIds],
      dependencies,
      telemetry: dependencies.map((dependency) => toTelemetry(
        telemetryByPair.get(pairKey(dependency.consumer_id, dependency.provider_id)),
      )),
    };
  });
}

function uncertaintyEvidence(
  frontier: UncertaintyFrontierResult,
  telemetryByPair: ReadonlyMap<string, RelationshipReconciliation>,
): ProofUncertaintyEvidence[] {
  return frontier.frontier.map((entry: UncertaintyFrontierEntry) => ({
    edgeId: entry.dependency.edge_id,
    providerId: entry.dependency.provider_id,
    consumerId: entry.dependency.consumer_id,
    uncertaintyReasons: [...entry.uncertaintyReasons],
    officialRisk: entry.officialRisk,
    relevant: entry.relevant,
    outcome: entry.outcome,
    differenceCount: entry.differenceCount,
    telemetry: toTelemetry(telemetryByPair.get(pairKey(entry.dependency.consumer_id, entry.dependency.provider_id))),
  }));
}

function pairEvidence(relationship: RelationshipReconciliation): ProofTelemetryPair {
  return {
    consumerId: relationship.consumerId,
    providerId: relationship.providerId,
    status: relationship.status,
    edgeIds: uniqueSorted(relationship.declaredEdges.map((dependency) => dependency.edge_id)),
    observationCount: relationship.observationCount,
    observationIds: [...relationship.observationIds],
  };
}

function telemetryEvidence(
  relationships: readonly RelationshipReconciliation[],
): ChangeProofEvidence["telemetry"] {
  const declaredNotObserved = relationships
    .filter((relationship) => relationship.status === "DECLARED_NOT_OBSERVED_IN_SAMPLE")
    .map(pairEvidence)
    .sort((a, b) => compareText(pairKey(a.consumerId, a.providerId), pairKey(b.consumerId, b.providerId)));
  const observedNotDeclared = relationships
    .filter((relationship) => relationship.status === "OBSERVED_NOT_DECLARED")
    .map(pairEvidence)
    .sort((a, b) => compareText(pairKey(a.consumerId, a.providerId), pairKey(b.consumerId, b.providerId)));
  return { declaredNotObserved, observedNotDeclared };
}

function recommendation(
  recommendationId: string,
  category: RecommendationCategory,
  priority: RecommendationPriority,
  rationale: string,
  componentIds: readonly string[],
  edgeIds: readonly string[],
  evidenceIds: readonly string[],
): EngineeringRecommendation {
  return {
    recommendationId,
    category,
    priority,
    rationale,
    componentIds: uniqueSorted(componentIds),
    edgeIds: uniqueSorted(edgeIds),
    evidenceIds: uniqueSorted(evidenceIds),
  };
}

function edgeIdsFor(impacts: readonly ImpactEntry[]): string[] {
  return uniqueSorted(impacts.flatMap((impact) => impact.edgeIds));
}

function recommendationsFor(
  analysis: ChangeImpactResult,
  frontier: UncertaintyFrontierResult,
  telemetry: ChangeProofEvidence["telemetry"],
  assumptions: readonly ScenarioOperation[],
): EngineeringRecommendation[] {
  const impacts = analysis.impacts.filter((impact) => impact.componentId !== analysis.root.componentId);
  const byRisk = (risk: RiskLevel): ImpactEntry[] => impacts.filter((impact) => impact.risk === risk);
  const high = byRisk("High");
  const degraded = byRisk("Degraded");
  const uncertain = byRisk("Uncertain");
  const relevantUncertain = frontier.frontier.filter((entry) => entry.relevant);
  const result: EngineeringRecommendation[] = [];

  if (high.length > 0) {
    result.push(recommendation(
      "REC-CONTRACT-COMPATIBILITY",
      "CONTRACT_COMPATIBILITY",
      "HIGH",
      "High-risk impacts traverse the listed dependency paths. Validate contract compatibility and integration behavior across every edge on those paths.",
      high.map((impact) => impact.componentId),
      edgeIdsFor(high),
      edgeIdsFor(high),
    ));
  }
  if (degraded.length > 0) {
    result.push(recommendation(
      "REC-FALLBACK-VALIDATION",
      "OPTIONAL_DEPENDENCY_FALLBACK",
      "MEDIUM",
      "Degraded impacts traverse the listed dependency paths. Validate optional-dependency behavior and fallback handling for those consumers.",
      degraded.map((impact) => impact.componentId),
      edgeIdsFor(degraded),
      edgeIdsFor(degraded),
    ));
  }
  if (uncertain.length > 0 || relevantUncertain.length > 0) {
    result.push(recommendation(
      "REC-DEPENDENCY-CLARIFICATION",
      "DEPENDENCY_CLARIFICATION",
      "MEDIUM",
      "Uncertain dependencies or outcomes remain. Clarify dependency ownership, contract type, strength, or evidence before relying on this result.",
      [...uncertain.map((impact) => impact.componentId), ...relevantUncertain.map((entry) => entry.dependency.consumer_id)],
      uniqueSorted([...edgeIdsFor(uncertain), ...relevantUncertain.map((entry) => entry.dependency.edge_id)]),
      relevantUncertain.map((entry) => entry.dependency.edge_id),
    ));
  }

  const contractOperations = assumptions.filter((operation) => operation.type === "OVERRIDE_DEPENDENCY" && operation.overrides.contractType !== undefined);
  if (contractOperations.length > 0) {
    result.push(recommendation(
      "REC-CONTRACT-RECLASSIFICATION",
      "CONTRACT_RECLASSIFICATION",
      "MEDIUM",
      "The scenario changes or removes contract classifications. Validate the intended contract type and consumer/provider expectations before acting on the simulation.",
      [],
      contractOperations.map((operation) => operation.edgeId),
      contractOperations.map((operation) => operation.edgeId),
    ));
  }

  const exclusions = assumptions.filter((operation) => operation.type === "EXCLUDE_DEPENDENCY");
  if (exclusions.length > 0) {
    result.push(recommendation(
      "REC-DEPENDENCY-EXCLUSION",
      "DEPENDENCY_EXCLUSION",
      "HIGH",
      "The scenario removes whole dependencies. Confirm the relationships are genuinely absent and review the resulting consumers before treating the simulation as a mitigation plan.",
      [],
      exclusions.map((operation) => operation.edgeId),
      exclusions.map((operation) => operation.edgeId),
    ));
  }
  if (telemetry.declaredNotObserved.length > 0) {
    result.push(recommendation(
      "REC-OBSERVATION-WINDOW",
      "OBSERVATION_WINDOW",
      "LOW",
      "The supplied telemetry sample has declared relationships without observations. Check the observation window and instrumentation before treating those relationships as inactive.",
      telemetry.declaredNotObserved.flatMap((pair) => [pair.consumerId, pair.providerId]),
      telemetry.declaredNotObserved.flatMap((pair) => pair.edgeIds),
      telemetry.declaredNotObserved.flatMap((pair) => pair.edgeIds),
    ));
  }
  if (telemetry.observedNotDeclared.length > 0) {
    result.push(recommendation(
      "REC-UNDECLARED-INTERACTION",
      "UNDECLARED_INTERACTION",
      "MEDIUM",
      "The supplied telemetry sample contains interactions without a declared dependency. Investigate the communication path before changing the official dependency inventory.",
      telemetry.observedNotDeclared.flatMap((pair) => [pair.consumerId, pair.providerId]),
      [],
      telemetry.observedNotDeclared.flatMap((pair) => pair.observationIds),
    ));
  }
  return result.sort((a, b) => compareText(a.recommendationId, b.recommendationId));
}

function limitationsFor(hypothetical: boolean): string[] {
  const limitations = [
    "This proof evaluates the supplied dataset with the official R1-R6 engine; it does not prove the source data is complete or correct.",
    "Risk levels are deterministic triage signals, not probabilities or real-outage predictions.",
    "Telemetry coverage is sample-bounded and never changes official risk or dependency facts.",
    "Fingerprints support artifact integrity and reproducibility; they are not an external cryptographic attestation.",
    "Recommendations are deterministic engineering prompts; a human must validate scope and approve changes.",
  ];
  if (hypothetical) {
    limitations.push(
      "The counterfactual is HYPOTHETICAL; its assumptions are not source records and do not establish that the assumed values are true.",
    );
  }
  return limitations;
}

export function createChangeProof(
  dataset: Dataset,
  changeId: string,
  options: ChangeProofOptions = {},
): ChangeProof {
  const change = dataset.changes.find((item) => item.change_id === changeId);
  if (change === undefined) {
    throw new AegisError("UNKNOWN_CHANGE", "Unknown change ID \"" + changeId + "\"", {
      entity: "Change",
      field: "change_id",
      recordId: changeId,
    });
  }

  const validatedScenario = options.scenario === undefined
    ? null
    : validateScenario(dataset, options.scenario);
  const counterfactualResult = validatedScenario === null
    ? null
    : createCounterfactualEngine(dataset).evaluate(changeId, validatedScenario);
  const frontier = analyzeUncertaintyFrontier(dataset, changeId);
  const baseline = counterfactualResult?.baseline ?? frontier.baseline;
  const counterfactual = counterfactualResult?.counterfactual ?? null;
  const delta = counterfactualResult?.delta ?? null;
  const assumptions = counterfactualResult?.assumptions ?? [];

  const reconciliation = reconcileTelemetry(dataset);
  const telemetryByPair = new Map(reconciliation.relationships.map((relationship) => [
    pairKey(relationship.consumerId, relationship.providerId),
    relationship,
  ] as const));
  const dependenciesById = new Map(dataset.dependencies.map((dependency) => [dependency.edge_id, dependency] as const));
  const telemetry = telemetryEvidence(reconciliation.relationships);
  const evidence: ChangeProofEvidence = {
    baselineAffected: affectedEvidence(baseline.impacts, dependenciesById, telemetryByPair),
    counterfactualAffected: counterfactual === null
      ? null
      : affectedEvidence(counterfactual.impacts, dependenciesById, telemetryByPair),
    uncertainty: {
      totalUncertain: frontier.summary.uncertainDependencyCount,
      relevantCount: frontier.summary.relevantFrontierCount,
      entries: uncertaintyEvidence(frontier, telemetryByPair),
    },
    telemetry,
  };
  const analyzed = counterfactual ?? baseline;
  const datasetFingerprint = fingerprintDataset(dataset);
  const rulesFingerprint = fingerprintRules(dataset);
  const scenarioFingerprint = validatedScenario === null ? null : fingerprintScenario(validatedScenario);
  const analysisFingerprint = fingerprintAnalysis({
    datasetFingerprint,
    rulesFingerprint,
    scenarioFingerprint,
    change,
    baseline,
    counterfactual,
    delta,
    assumptions,
  });

  return {
    schemaVersion: CHANGE_PROOF_SCHEMA_VERSION,
    proofType: validatedScenario === null ? "BASELINE" : "HYPOTHETICAL",
    change,
    provenance: {
      datasetFingerprint,
      rulesFingerprint,
      scenarioFingerprint,
      analysisFingerprint,
    },
    baseline,
    counterfactual,
    delta,
    assumptions,
    evidence,
    recommendations: recommendationsFor(analyzed, frontier, telemetry, assumptions),
    limitations: limitationsFor(validatedScenario !== null),
    disclaimers: {
      simulatedRiskExposure: true,
      realOutagePrediction: false,
      scenarioAssumptionsAreFacts: false,
      automaticDeploymentApproval: false,
    },
  };
}
