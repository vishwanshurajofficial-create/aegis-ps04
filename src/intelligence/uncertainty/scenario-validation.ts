import type { Dataset } from "../../domain/types.js";
import { parseCounterfactualScenario, ScenarioValidationError } from "./schemas.js";
import type { CounterfactualScenario, ScenarioOperation } from "./types.js";

export function validateScenario(dataset: Dataset, input: unknown): CounterfactualScenario {
  const scenario = parseCounterfactualScenario(input);
  const knownEdges = new Set(dataset.dependencies.map((dependency) => dependency.edge_id));
  const seenEdges = new Set<string>();

  for (const operation of scenario.operations) {
    if (!knownEdges.has(operation.edgeId)) {
      throw new ScenarioValidationError("edgeId", "unknown edge \"" + operation.edgeId + "\"");
    }
    if (seenEdges.has(operation.edgeId)) {
      throw new ScenarioValidationError("edgeId", "duplicate or contradictory operation for \"" + operation.edgeId + "\"");
    }
    seenEdges.add(operation.edgeId);
  }

  return { ...scenario, operations: sortScenarioOperations(scenario.operations) };
}

/** Operations are independent (one per edge), so edge-ID order is deterministic. */
export function sortScenarioOperations(
  operations: readonly ScenarioOperation[],
): ScenarioOperation[] {
  return [...operations].sort((a, b) => (a.edgeId < b.edgeId ? -1 : a.edgeId > b.edgeId ? 1 : 0));
}
