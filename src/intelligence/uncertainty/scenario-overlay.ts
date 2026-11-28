import type { Dataset, Dependency } from "../../domain/types.js";
import { validateScenario } from "./scenario-validation.js";
import type { CounterfactualScenario, DependencyOverrides, ScenarioOperation } from "./types.js";

function resolve<T>(value: T | null | undefined, original: T): T | null {
  return value === undefined ? original : value;
}

function applyOverrides(dependency: Dependency, overrides: DependencyOverrides): Dependency {
  return {
    ...dependency,
    strength: resolve(overrides.strength, dependency.strength),
    evidence: resolve(overrides.evidence, dependency.evidence),
    contract_type: resolve(overrides.contractType, dependency.contract_type),
  };
}

function overlayDependency(dependency: Dependency, operation: ScenarioOperation): Dependency | null {
  if (operation.type === "EXCLUDE_DEPENDENCY") return null;
  return applyOverrides(dependency, operation.overrides);
}

export function applyScenarioOverlay(
  dataset: Dataset,
  scenario: CounterfactualScenario,
): Dataset {
  const validated = validateScenario(dataset, scenario);
  const byEdge = new Map(validated.operations.map((operation) => [operation.edgeId, operation] as const));
  const dependencies: Dependency[] = [];

  for (const dependency of dataset.dependencies) {
    const operation = byEdge.get(dependency.edge_id);
    if (operation === undefined) {
      dependencies.push({ ...dependency });
      continue;
    }
    const overlaid = overlayDependency(dependency, operation);
    if (overlaid !== null) dependencies.push(overlaid);
  }

  return {
    components: dataset.components.map((component) => ({ ...component })),
    dependencies,
    changes: dataset.changes.map((change) => ({ ...change })),
    rules: dataset.rules.map((rule) => ({ ...rule })),
    telemetry: dataset.telemetry.map((item) => ({ ...item })),
  };
}
