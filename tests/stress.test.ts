import { describe, expect, it } from "vitest";
import {
  MAX_STRESS_COMPONENTS,
  MAX_STRESS_DEPENDENCIES,
  STRESS_PROFILES,
  applyScenarioOverlay,
  compareImpactResults,
  createCounterfactualEngine,
  createImpactEngine,
  generateSyntheticGraph,
  validateDataset,
  type CounterfactualScenario,
} from "../src/index.js";

function scenario(): CounterfactualScenario {
  return {
    scenarioId: "STRESS-TEST",
    title: "Stress fixture scenario",
    description: "Small deterministic fixture for graph-shape tests",
    operations: [
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L000001", assumptionReason: "Fixture override", overrides: { strength: "Hard", evidence: "Confirmed" } },
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L000003", assumptionReason: "Fixture exclusion" },
    ],
  };
}

describe("synthetic graph stress fixtures", () => {
  it("is byte-for-byte deterministic for the same profile", () => {
    const first = generateSyntheticGraph({ id: "small", components: 100, dependencies: 300, seed: 42 });
    const second = generateSyntheticGraph({ id: "small", components: 100, dependencies: 300, seed: 42 });
    expect(second).toEqual(first);
    expect(first.dataset.components).toHaveLength(100);
    expect(first.dataset.dependencies).toHaveLength(300);
    expect(new Set(first.dataset.dependencies.map((item) => item.edge_id)).size).toBe(300);
    expect(validateDataset(first.dataset)).toEqual(first.dataset);
  });

  it("covers fan-out, chains, alternate paths, cycles, self-loops, and a disconnected region", () => {
    const graph = generateSyntheticGraph({ id: "shape", components: 100, dependencies: 400, seed: 7 });
    expect(graph.shape.fanOutEdgeCount).toBeGreaterThan(1);
    expect(graph.shape.chainEdgeCount).toBeGreaterThan(1);
    expect(graph.shape.cycleEdgeCount).toBeGreaterThan(0);
    expect(graph.shape.selfLoopCount).toBeGreaterThan(0);
    expect(graph.shape.disconnectedEdgeCount).toBeGreaterThan(0);
    expect(graph.shape.weakComponentCount).toBeGreaterThan(1);
    expect(graph.shape.maxOutDegree).toBeGreaterThan(1);
    expect(graph.dataset.dependencies).toHaveLength(400);
    const direct = graph.dataset.dependencies.some((item) => item.provider_id === "S000001" && item.consumer_id === "S000003");
    const via = graph.dataset.dependencies.some((item) => item.provider_id === "S000001" && item.consumer_id === "S000002")
      && graph.dataset.dependencies.some((item) => item.provider_id === "S000002" && item.consumer_id === "S000003");
    expect(direct && via).toBe(true);
  });

  it("terminates on cycles and keeps repeated analyses deterministic", () => {
    const graph = generateSyntheticGraph({ id: "cycle", components: 300, dependencies: 900, seed: 99 });
    const dataset = validateDataset(graph.dataset);
    const engine = createImpactEngine(dataset);
    const first = engine.analyzeChange("CH001");
    const second = engine.analyzeChange("CH001");
    expect(second).toEqual(first);
    expect(first.impacts.length).toBeGreaterThan(0);
    expect(first.impacts.length).toBeLessThanOrEqual(dataset.components.length);
  });

  it("runs the same official analyses against a compound overlay", () => {
    const graph = generateSyntheticGraph({ id: "compound", components: 300, dependencies: 900, seed: 123 });
    const dataset = validateDataset(graph.dataset);
    const overlay = applyScenarioOverlay(dataset, scenario());
    expect(overlay.dependencies).toHaveLength(dataset.dependencies.length - 1);
    expect(overlay.dependencies.find((item) => item.edge_id === "L000001")?.strength).toBe("Hard");
    expect(dataset.dependencies.find((item) => item.edge_id === "L000003")).toBeDefined();
    const baseline = createImpactEngine(dataset).analyzeChange("CH001");
    const counterfactual = createCounterfactualEngine(dataset).evaluate("CH001", scenario());
    expect(counterfactual.baseline).toEqual(baseline);
    expect(compareImpactResults(baseline, counterfactual.counterfactual)).toEqual(counterfactual.delta);
  });

  it("rejects profiles beyond the explicit allocation safeguards", () => {
    expect(() => generateSyntheticGraph({ id: "too-many", components: MAX_STRESS_COMPONENTS + 1, dependencies: 1, seed: 1 })).toThrow();
    expect(() => generateSyntheticGraph({ id: "too-small", components: 1, dependencies: 1, seed: 1 })).toThrow();
    expect(() => generateSyntheticGraph({ id: "no-edges", components: 2, dependencies: 0, seed: 1 })).toThrow();
    expect(() => generateSyntheticGraph({ id: "fractional", components: 2.5, dependencies: 1, seed: 1 })).toThrow();
    expect(() => generateSyntheticGraph({ id: "too-large", components: 2, dependencies: MAX_STRESS_DEPENDENCIES + 1, seed: 1 })).toThrow();
    expect(STRESS_PROFILES.map((profile) => profile.id)).toEqual(["participant", "small", "medium", "large"]);
  });
});
