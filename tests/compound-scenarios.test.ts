import { describe, expect, it } from "vitest";
import {
  ScenarioValidationError,
  applyScenarioOverlay,
  compareImpactResults,
  createCounterfactualEngine,
  createImpactEngine,
  validateScenario,
  type CounterfactualScenario,
  type Dataset,
  type Dependency,
} from "../src/index.js";
import { change } from "./fixtures/changes.js";
import { components } from "./fixtures/components.js";
import { makeDataset } from "./fixtures/dataset.js";
import { dependency } from "./fixtures/dependencies.js";

function dataset(dependencies: Dependency[], changeType: Parameters<typeof change>[2] = "Event incompatible"): Dataset {
  const ids = [...new Set(dependencies.flatMap((item) => [item.provider_id, item.consumer_id]))].sort();
  return makeDataset({
    components: components(...ids),
    dependencies,
    changes: [change("CH001", "S001", changeType)],
  });
}

function scenario(operations: CounterfactualScenario["operations"]): CounterfactualScenario {
  return {
    scenarioId: "COMPOUND-001",
    title: "Compound fixture",
    description: "Fixture compound scenario",
    operations,
  };
}

describe("compound scenarios", () => {
  it("canonicalizes multiple operations and is invariant to input order", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S001", "Event", "Unknown", "Inferred"),
      dependency("L003", "S004", "S003", "API", "Hard", "Confirmed"),
    ]);
    const operations: CounterfactualScenario["operations"] = [
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L003", assumptionReason: "Remove contract", overrides: { contractType: null } },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Promote", overrides: { strength: "Hard", evidence: "Confirmed" } },
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L001", assumptionReason: "Remove edge" },
    ];
    const forward = validateScenario(ds, scenario(operations));
    const reverse = validateScenario(ds, scenario([...operations].reverse()));
    expect(forward.operations.map((operation) => operation.edgeId + ":" + operation.type)).toEqual([
      "L001:EXCLUDE_DEPENDENCY",
      "L002:OVERRIDE_DEPENDENCY",
      "L003:OVERRIDE_DEPENDENCY",
    ]);
    expect(validateScenario(ds, reverse).operations).toEqual(forward.operations);
    const first = createCounterfactualEngine(ds).evaluate("CH001", forward);
    const second = createCounterfactualEngine(ds).evaluate("CH001", reverse);
    expect(second).toEqual(first);
    expect(second.baseline).toEqual(createImpactEngine(ds).analyzeChange("CH001"));
  });

  it("keeps contract removal distinct from whole-dependency removal", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "Event", "Hard", "Confirmed"),
    ]);
    const contractRemoval = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Unknown contract", overrides: { contractType: null } },
    ]));
    const edgeRemoval = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Absent edge" },
    ]));
    expect(contractRemoval.delta.affectedSetChanged).toBe(false);
    expect(contractRemoval.counterfactual.impacts.map((impact) => impact.componentId)).toEqual(["S002", "S003"]);
    expect(edgeRemoval.delta.removed.map((impact) => impact.componentId)).toEqual(["S003"]);
    const overlay = applyScenarioOverlay(ds, scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Unknown contract", overrides: { contractType: null } },
    ]));
    expect(overlay.dependencies.find((item) => item.edge_id === "L002")?.contract_type).toBeNull();
    expect(overlay.dependencies).toHaveLength(2);
  });

  it("makes two individually harmless assumptions decisive only together", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred"),
      dependency("L002", "S003", "S002", "API", "Unknown", "Inferred"),
    ]);
    const baseline = createImpactEngine(ds).analyzeChange("CH001");
    expect(baseline.impacts.map((impact) => impact.componentId + ":" + impact.risk)).toEqual([
      "S002:Uncertain",
      "S003:Uncertain",
    ]);
    const first = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "First promotion", overrides: { strength: "Hard", evidence: "Confirmed" } },
    ]));
    const second = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Second promotion", overrides: { strength: "Hard", evidence: "Confirmed" } },
    ]));
    const compound = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "First promotion", overrides: { strength: "Hard", evidence: "Confirmed" } },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Second promotion", overrides: { strength: "Hard", evidence: "Confirmed" } },
    ]));
    expect(first.counterfactual.impacts.map((impact) => impact.componentId + ":" + impact.risk)).toEqual([
      "S002:High",
      "S003:Uncertain",
    ]);
    expect(second.counterfactual.impacts.map((impact) => impact.componentId + ":" + impact.risk)).toEqual([
      "S002:Uncertain",
      "S003:Uncertain",
    ]);
    expect(compound.counterfactual.impacts.map((impact) => impact.componentId + ":" + impact.risk)).toEqual([
      "S002:High",
      "S003:High",
    ]);
    expect(compound.delta.added).toEqual([]);
    expect(compound.delta.riskChanges.map((item) => item.componentId + ":" + item.beforeRisk + "->" + item.afterRisk)).toEqual([
      "S002:Uncertain->High",
      "S003:Uncertain->High",
    ]);
  });

  it("compares two alternative compound scenarios from their counterfactual results", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred"),
      dependency("L002", "S003", "S002", "API", "Unknown", "Inferred"),
    ]);
    const hard = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "Hard", overrides: { strength: "Hard", evidence: "Confirmed" } },
    ]));
    const soft = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "Soft", overrides: { strength: "Soft", evidence: "Confirmed" } },
    ]));
    const comparison = compareImpactResults(hard.counterfactual, soft.counterfactual);
    expect(comparison.riskChanges.map((item) => item.componentId + ":" + item.beforeRisk + "->" + item.afterRisk)).toEqual([
      "S002:High->Degraded",
    ]);
    expect(comparison.pathChanges).toEqual([]);
  });

  it("rejects an invalid operation without producing an overlay or result", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    const original = JSON.stringify(ds);
    expect(() => createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "Valid", overrides: { strength: "Soft" } },
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L999", assumptionReason: "Invalid" },
    ]))).toThrowError(ScenarioValidationError);
    expect(JSON.stringify(ds)).toBe(original);
  });
});
