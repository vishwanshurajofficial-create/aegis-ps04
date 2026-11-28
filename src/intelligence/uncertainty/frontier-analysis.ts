import { AegisError } from "../../domain/errors.js";
import { isFirstHopEligible } from "../../domain/change-types.js";
import type { Dataset, Dependency } from "../../domain/types.js";
import { classifyEdgeRisk } from "../../engine/classify-edge-risk.js";
import { createImpactEngine } from "../../engine/analyze-change.js";
import { normalizeChange } from "../../engine/normalize-change.js";
import { buildGraph } from "../../graph/build-graph.js";
import { reachableStates, type TraversalNode } from "../../graph/reachability.js";
import { aggregateObservations } from "../telemetry/aggregate-observations.js";
import { createTelemetryExplorer } from "../telemetry/reconcile.js";
import { compareText } from "../telemetry/statistics.js";
import type { TelemetryExplorer } from "../telemetry/types.js";
import { createCounterfactualEngine } from "./counterfactual-engine.js";
import type {
  FrontierOutcome,
  FrontierPromotion,
  FrontierTelemetryContext,
  OverrideDependencyOperation,
  UncertaintyDisclaimers,
  UncertaintyFrontierEntry,
  UncertaintyFrontierResult,
  UncertaintyReason,
} from "./types.js";

const DISCLAIMERS: UncertaintyDisclaimers = {
  hypothesesAreFacts: false,
  telemetryEstablishesDependency: false,
  realOutagePrediction: false,
};

const OUTCOME_RANK: Readonly<Record<FrontierOutcome, number>> = {
  CHANGES_AFFECTED_SET: 0,
  CHANGES_RISK: 1,
  CHANGES_PATH: 2,
  NO_CHANGE_TO_BEST_RESULT: 3,
  NOT_RELEVANT: 4,
};

function uncertaintyReasons(dependency: Dependency): UncertaintyReason[] {
  const reasons: UncertaintyReason[] = [];
  if (dependency.strength === null) reasons.push("MISSING_STRENGTH");
  if (dependency.evidence === null) reasons.push("MISSING_EVIDENCE");
  if (dependency.strength === "Unknown") reasons.push("UNKNOWN_STRENGTH");
  if (dependency.evidence === "Inferred") reasons.push("INFERRED_EVIDENCE");
  return reasons;
}

function telemetryContext(explorer: TelemetryExplorer, dependency: Dependency): FrontierTelemetryContext {
  const evidence = explorer.getRelationshipEvidence(dependency.consumer_id, dependency.provider_id);
  const aggregate = aggregateObservations(evidence.observations);
  return {
    found: evidence.found,
    status: evidence.status,
    observationCount: aggregate.observationCount,
    totalReportedCalls: aggregate.totalReportedCalls,
    latencyMs: aggregate.latencyMs,
  };
}

function provisionalOutcome(delta: {
  readonly affectedSetChanged: boolean;
  readonly anyRiskChanged: boolean;
  readonly anyPathChanged: boolean;
}): FrontierOutcome {
  if (delta.affectedSetChanged) return "CHANGES_AFFECTED_SET";
  if (delta.anyRiskChanged) return "CHANGES_RISK";
  if (delta.anyPathChanged) return "CHANGES_PATH";
  return "NO_CHANGE_TO_BEST_RESULT";
}

function differenceCount(delta: {
  readonly counts: { readonly added: number; readonly removed: number; readonly changedRisk: number; readonly changedPath: number };
}): number {
  return delta.counts.added + delta.counts.removed + delta.counts.changedRisk + delta.counts.changedPath;
}

function promotionOperation(edgeId: string): OverrideDependencyOperation {
  return {
    type: "OVERRIDE_DEPENDENCY",
    edgeId,
    assumptionReason: "Hypothetically resolve this dependency as Hard and Confirmed",
    overrides: { strength: "Hard", evidence: "Confirmed" },
  };
}

function compareEntries(a: UncertaintyFrontierEntry, b: UncertaintyFrontierEntry): number {
  return OUTCOME_RANK[a.outcome] - OUTCOME_RANK[b.outcome]
    || b.differenceCount - a.differenceCount
    || compareText(a.dependency.edge_id, b.dependency.edge_id);
}

function findChange(dataset: Dataset, changeId: string) {
  const change = dataset.changes.find((candidate) => candidate.change_id === changeId);
  if (change === undefined) {
    throw new AegisError("UNKNOWN_CHANGE", "Unknown change: " + changeId, {
      entity: "Change",
      recordId: changeId,
    });
  }
  return change;
}

/**
 * Structural relevance reuses the engine's expanded traversal states with only
 * R2 applied. It deliberately does not threshold by edge risk: a weak edge can
 * still be structurally relevant even when a stronger alternative dominates it.
 */
function edgeIsRelevant(
  dependency: Dependency,
  nodes: ReadonlyMap<string, TraversalNode>,
  requiredContract: ReturnType<typeof normalizeChange>["requiredContract"],
): boolean {
  for (const node of nodes.values()) {
    if (node.state.componentId !== dependency.provider_id) continue;
    if (node.state.phase === "INITIAL" && !isFirstHopEligible(requiredContract, dependency)) continue;
    return true;
  }
  return false;
}

export function analyzeUncertaintyFrontier(dataset: Dataset, changeId: string): UncertaintyFrontierResult {
  const change = findChange(dataset, changeId);
  const normalized = normalizeChange(change);
  const baseline = createImpactEngine(dataset).analyzeChange(changeId);
  const graph = buildGraph(dataset);
  const explorer = createTelemetryExplorer(dataset);
  const counterfactualEngine = createCounterfactualEngine(dataset);
  const reachable = reachableStates(
    graph,
    normalized.componentId,
    (dependency, phase) => phase === "DOWNSTREAM" || isFirstHopEligible(normalized.requiredContract, dependency),
  );
  const uncertain = dataset.dependencies
    .filter((dependency) => classifyEdgeRisk(dependency) === "Uncertain")
    .sort((a, b) => compareText(a.edge_id, b.edge_id));
  const frontier: UncertaintyFrontierEntry[] = [];

  for (const dependency of uncertain) {
    const relevant = edgeIsRelevant(dependency, reachable.nodes, normalized.requiredContract);
    let promotion: FrontierPromotion | null = null;
    let outcome: FrontierOutcome = "NOT_RELEVANT";
    let differences = 0;

    if (relevant) {
      const operation = promotionOperation(dependency.edge_id);
      const scenarioId = "frontier-" + changeId + "-" + dependency.edge_id;
      const result = counterfactualEngine.evaluate(changeId, {
        scenarioId,
        title: "Promote " + dependency.edge_id,
        description: "Single-edge hypothetical promotion to Hard and Confirmed.",
        operations: [operation],
      });
      promotion = {
        scenarioId,
        assumption: operation,
        counterfactual: result.counterfactual,
        delta: result.delta,
      };
      outcome = provisionalOutcome(result.delta);
      differences = differenceCount(result.delta);
    }

    frontier.push({
      dependency,
      uncertaintyReasons: uncertaintyReasons(dependency),
      officialRisk: "Uncertain",
      telemetry: telemetryContext(explorer, dependency),
      relevant,
      promotion,
      outcome,
      differenceCount: differences,
    });
  }

  frontier.sort(compareEntries);
  const relevantEntries = frontier.filter((entry) => entry.relevant);
  return {
    changeId,
    baseline,
    summary: {
      uncertainDependencyCount: frontier.length,
      relevantFrontierCount: relevantEntries.length,
      outcomeChangingCount: relevantEntries.filter((entry) => entry.outcome !== "NO_CHANGE_TO_BEST_RESULT").length,
      noChangeToBestResultCount: relevantEntries.filter((entry) => entry.outcome === "NO_CHANGE_TO_BEST_RESULT").length,
    },
    frontier,
    disclaimers: { ...DISCLAIMERS },
  };
}
