import { isFirstHopEligible, type NormalizedChange } from "../domain/change-types.js";
import { AegisError } from "../domain/errors.js";
import { RISK_ORDER, RISK_RANK } from "../domain/risk.js";
import type { ChangeImpactResult, Dataset, ImpactEngine, ImpactEntry } from "../domain/types.js";
import type { DependencyGraph } from "../graph/adjacency.js";
import { buildGraph } from "../graph/build-graph.js";
import { reachableStates, type TraversalPhase } from "../graph/reachability.js";
import { classifyEdgeRisk } from "./classify-edge-risk.js";
import { normalizeChange } from "./normalize-change.js";
import { reconstructPath } from "./path-selection.js";
import { buildResult } from "./result-builder.js";

/**
 * Three descending threshold passes implement maximum-bottleneck paths:
 * for threshold t, BFS only crosses edges with rank >= t. The first t that
 * reaches a component is the strongest path risk to it (widest-path property).
 */
function analyzeNormalized(graph: DependencyGraph, change: NormalizedChange): ChangeImpactResult {
  if (!graph.componentIds.has(change.componentId)) {
    throw new AegisError(
      "UNKNOWN_COMPONENT",
      "Change " + change.changeId + ": component_id \"" + change.componentId + "\" does not resolve to a component",
      { entity: "Change", field: "component_id", recordId: change.changeId },
    );
  }

  const entries = new Map<string, ImpactEntry>();

  for (const risk of RISK_ORDER) {
    const threshold = RISK_RANK[risk];
    const reachable = reachableStates(graph, change.componentId, (dependency, phase: TraversalPhase) => {
      if (phase === "INITIAL" && !isFirstHopEligible(change.requiredContract, dependency)) {
        return false;
      }
      return RISK_RANK[classifyEdgeRisk(dependency)] >= threshold;
    });

    for (const [componentId, stateKey] of reachable.componentFirstSeen) {
      if (entries.has(componentId)) continue;
      const path = reconstructPath(stateKey, reachable.nodes);
      entries.set(componentId, {
        componentId,
        risk,
        hopCount: path.hopCount,
        componentIds: path.componentIds,
        edgeIds: path.edgeIds,
        pathDependencies: path.pathDependencies,
      });
    }
  }

  return buildResult(change.changeId, change.componentId, [...entries.values()]);
}

export function createImpactEngine(dataset: Dataset): ImpactEngine {
  const graph = buildGraph(dataset);
  const changes = new Map(dataset.changes.map((change) => [change.change_id, change] as const));

  return {
    analyzeChange(changeId: string) {
      const change = changes.get(changeId);
      if (change === undefined) {
        throw new AegisError("UNKNOWN_CHANGE", "Unknown change: " + changeId, {
          entity: "Change",
          recordId: changeId,
        });
      }
      return analyzeNormalized(graph, normalizeChange(change));
    },
  };
}
