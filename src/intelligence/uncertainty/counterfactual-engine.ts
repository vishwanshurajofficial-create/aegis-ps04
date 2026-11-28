import type { Dataset } from "../../domain/types.js";
import { createImpactEngine } from "../../engine/analyze-change.js";
import { compareImpactResults } from "./impact-diff.js";
import { applyScenarioOverlay } from "./scenario-overlay.js";
import { validateScenario } from "./scenario-validation.js";
import type {
  CounterfactualEngine,
  CounterfactualResult,
  CounterfactualScenario,
  ScenarioOperation,
} from "./types.js";

export const COUNTERFACTUAL_SCHEMA_VERSION = "1.0";

function copyOperations(operations: readonly ScenarioOperation[]): ScenarioOperation[] {
  return operations.map((operation) => operation.type === "OVERRIDE_DEPENDENCY"
    ? { ...operation, overrides: { ...operation.overrides } }
    : { ...operation });
}

export function createCounterfactualEngine(dataset: Dataset): CounterfactualEngine {
  const baselineEngine = createImpactEngine(dataset);

  return {
    evaluate(changeId: string, scenario: CounterfactualScenario): CounterfactualResult {
      const validated = validateScenario(dataset, scenario);
      const baseline = baselineEngine.analyzeChange(changeId);
      const counterfactual = createImpactEngine(applyScenarioOverlay(dataset, validated)).analyzeChange(changeId);
      return {
        schemaVersion: COUNTERFACTUAL_SCHEMA_VERSION,
        scenarioId: validated.scenarioId,
        changeId,
        classification: "HYPOTHETICAL",
        baseline,
        counterfactual,
        delta: compareImpactResults(baseline, counterfactual),
        assumptions: copyOperations(validated.operations),
        disclaimers: {
          originalDatasetMutated: false,
          officialBenchmarkChanged: false,
          hypothesisIsActualFact: false,
          realOutagePrediction: false,
        },
      };
    },
  };
}
