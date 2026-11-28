import { describe, expect, it } from "vitest";
import {
  AegisError,
  ScenarioValidationError,
  analyzeUncertaintyFrontier,
  applyScenarioOverlay,
  classifyEdgeRisk,
  compareImpactResults,
  createCounterfactualEngine,
  createImpactEngine,
  createUncertaintyFrontier,
  parseCounterfactualScenario,
  renderCounterfactualMarkdown,
  renderUncertaintyFrontierMarkdown,
  sortScenarioOperations,
  validateScenario,
  type CounterfactualScenario,
  type Dataset,
  type Dependency,
  type DependencyOverrides,
} from "../src/index.js";
import { analyzeUncertaintyFrontier as analyzeViaSensitivity } from "../src/intelligence/uncertainty/sensitivity-analysis.js";
import { change } from "./fixtures/changes.js";
import { components } from "./fixtures/components.js";
import { makeDataset } from "./fixtures/dataset.js";
import { dependency } from "./fixtures/dependencies.js";
import { observation } from "./fixtures/telemetry.js";

function dataset(
  dependencies: Dependency[],
  changeType: Parameters<typeof change>[2] = "Event incompatible",
  telemetry: Dataset["telemetry"] = [],
): Dataset {
  const ids = [...new Set(dependencies.flatMap((item) => [item.provider_id, item.consumer_id]))].sort();
  return makeDataset({
    components: components(...ids),
    dependencies,
    changes: [change("CH001", "S001", changeType)],
    telemetry,
  });
}

function scenario(
  operations: CounterfactualScenario["operations"],
  scenarioId = "SCN001",
): CounterfactualScenario {
  return {
    scenarioId,
    title: "Fixture scenario",
    description: "Fixture hypothetical scenario",
    operations,
  };
}

function overrideScenario(
  edgeId: string,
  overrides: DependencyOverrides,
): CounterfactualScenario {
  return scenario([{
    type: "OVERRIDE_DEPENDENCY",
    edgeId,
    assumptionReason: "Fixture assumption",
    overrides,
  }]);
}

function freeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

describe("uncertainty frontier", () => {
  it("returns an empty frontier when no dependency is uncertain", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    expect(result.summary).toEqual({
      uncertainDependencyCount: 0,
      relevantFrontierCount: 0,
      outcomeChangingCount: 0,
      noChangeToBestResultCount: 0,
    });
    expect(result.frontier).toEqual([]);
    expect(result.baseline.summary.totalAffected).toBe(1);
  });

  it("promotes a first-hop uncertain edge and keeps telemetry separate from risk", () => {
    const ds = dataset(
      [dependency("L001", "S002", "S001", "Event", "Unknown", "Observed")],
      "Event incompatible",
      [observation("O001", "S002", "S001", { calls: 7, latency_ms: 30 })],
    );
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    expect(result.baseline.impacts[0]?.risk).toBe("Uncertain");
    expect(result.summary).toEqual({
      uncertainDependencyCount: 1,
      relevantFrontierCount: 1,
      outcomeChangingCount: 1,
      noChangeToBestResultCount: 0,
    });
    const entry = result.frontier[0];
    expect(entry?.relevant).toBe(true);
    expect(entry?.outcome).toBe("CHANGES_RISK");
    expect(entry?.officialRisk).toBe("Uncertain");
    expect(entry?.uncertaintyReasons).toEqual(["UNKNOWN_STRENGTH"]);
    expect(entry?.telemetry).toMatchObject({
      found: true,
      status: "DECLARED_AND_OBSERVED",
      observationCount: 1,
      totalReportedCalls: 7,
    });
    expect(entry?.promotion?.counterfactual.impacts[0]?.risk).toBe("High");
    expect(entry?.promotion?.delta.riskChanges).toEqual([
      { componentId: "S002", beforeRisk: "Uncertain", afterRisk: "High" },
    ]);
  });

  it("distinguishes outside the reachable region from R2 first-hop blocking", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S004", "S003", "Event", "Unknown", "Inferred"),
      dependency("L003", "S005", "S001", "Data", "Unknown", "Inferred"),
    ]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    expect(result.summary.relevantFrontierCount).toBe(0);
    for (const entry of result.frontier) {
      expect(entry.relevant).toBe(false);
      expect(entry.outcome).toBe("NOT_RELEVANT");
      expect(entry.promotion).toBeNull();
    }
  });

  it("uses the downstream phase when a cycle returns to the root", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S001", "S002", "Auth", "Hard", "Confirmed"),
      dependency("L003", "S003", "S001", "Data", "Unknown", "Inferred"),
    ]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    const entry = result.frontier.find((item) => item.dependency.edge_id === "L003");
    expect(entry?.relevant).toBe(true);
    expect(entry?.outcome).toBe("CHANGES_RISK");
    expect(entry?.promotion?.delta.riskChanges).toEqual([
      { componentId: "S003", beforeRisk: "Uncertain", afterRisk: "High" },
    ]);
  });

  it("treats an edge as relevant after downstream R3 propagation", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "Auth", "Unknown", "Inferred"),
    ]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    expect(result.summary.relevantFrontierCount).toBe(1);
    expect(result.frontier[0]?.dependency.edge_id).toBe("L002");
    expect(result.frontier[0]?.outcome).toBe("CHANGES_RISK");
    expect(result.frontier[0]?.promotion?.delta.riskChanges).toEqual([
      { componentId: "S003", beforeRisk: "Uncertain", afterRisk: "High" },
    ]);
  });

  it("reports NO_CHANGE when a stronger alternative path already dominates", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S002", "S001", "Event", "Hard", "Inferred"),
    ]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    const entry = result.frontier[0];
    expect(entry?.relevant).toBe(true);
    expect(entry?.outcome).toBe("NO_CHANGE_TO_BEST_RESULT");
    expect(result.summary.noChangeToBestResultCount).toBe(1);
    expect(entry?.differenceCount).toBe(0);
  });

  it("detects a best-path change without a risk change", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S001", "Event", "Unknown", "Inferred"),
      dependency("L003", "S003", "S002", "API", "Hard", "Confirmed"),
    ]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    const entry = result.frontier.find((item) => item.dependency.edge_id === "L002");
    expect(entry?.outcome).toBe("CHANGES_PATH");
    expect(entry?.promotion?.delta.anyRiskChanged).toBe(false);
    expect(entry?.promotion?.delta.pathChanges).toEqual([
      {
        componentId: "S003",
        beforeEdgeIds: ["L001", "L003"],
        afterEdgeIds: ["L002"],
        beforeComponentIds: ["S001", "S002", "S003"],
        afterComponentIds: ["S001", "S003"],
      },
    ]);
  });

  it("sorts investigation candidates and exposes telemetry-only evidence", () => {
    const ds = dataset(
      [
        dependency("L002", "S003", "S001", "Event", "Unknown", "Inferred"),
        dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred"),
      ],
      "Event incompatible",
      [observation("O001", "S002", "S001")],
    );
    const result = analyzeUncertaintyFrontier(ds, "CH001");
    expect(result.frontier.map((entry) => entry.dependency.edge_id)).toEqual(["L001", "L002"]);
    const noTelemetry = result.frontier.find((entry) => entry.dependency.edge_id === "L002");
    expect(noTelemetry?.telemetry).toMatchObject({ status: "DECLARED_NOT_OBSERVED_IN_SAMPLE", observationCount: 0 });
    expect(noTelemetry?.telemetry.totalReportedCalls).toBe(0);
  });

  it("rejects an unknown change with the official error code", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred")]);
    expect(() => createUncertaintyFrontier(ds).analyzeChange("MISSING")).toThrowError(AegisError);
    try {
      createUncertaintyFrontier(ds).analyzeChange("MISSING");
    } catch (error) {
      expect((error as AegisError).code).toBe("UNKNOWN_CHANGE");
    }
  });
});

describe("scenario overlay and counterfactual engine", () => {
  it("overrides strength and evidence without changing endpoints", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Inferred")]);
    const result = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", {
      strength: "Soft",
      evidence: "Confirmed",
    }));
    expect(result.classification).toBe("HYPOTHETICAL");
    expect(result.counterfactual.impacts[0]?.risk).toBe("Degraded");
    expect(result.delta.riskChanges).toEqual([
      { componentId: "S002", beforeRisk: "Uncertain", afterRisk: "Degraded" },
    ]);
    expect(result.delta.before.totalAffected).toBe(1);
    expect(result.delta.after.totalAffected).toBe(1);
    expect(result.assumptions[0]?.type).toBe("OVERRIDE_DEPENDENCY");
  });

  it("supports Unknown and Inferred assumptions and explicit null semantics", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    const unknown = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { strength: "Unknown" }));
    const inferred = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { evidence: "Inferred" }));
    const missing = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { strength: null, evidence: null }));
    expect(unknown.counterfactual.impacts[0]?.risk).toBe("Uncertain");
    expect(inferred.counterfactual.impacts[0]?.risk).toBe("Uncertain");
    expect(missing.counterfactual.impacts[0]?.risk).toBe("Uncertain");
  });

  it("can change a contract assumption and add a previously unaffected component", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Data", "Hard", "Confirmed")]);
    const result = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { contractType: "Event" }));
    expect(result.baseline.impacts).toEqual([]);
    expect(result.delta.added).toEqual([
      { componentId: "S002", risk: "High", hopCount: 1, componentIds: ["S001", "S002"], edgeIds: ["L001"] },
    ]);
    expect(result.delta.affectedSetChanged).toBe(true);
    expect(result.delta.riskChanges).toEqual([]);
  });

  it("excludes a dependency only from the overlay", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "API", "Hard", "Confirmed"),
    ]);
    const original = JSON.stringify(ds);
    const result = createCounterfactualEngine(ds).evaluate("CH001", scenario([{
      type: "EXCLUDE_DEPENDENCY",
      edgeId: "L002",
      assumptionReason: "Assume the recorded dependency does not exist",
    }]));
    expect(result.delta.removed).toEqual([
      { componentId: "S003", risk: "High", hopCount: 2, componentIds: ["S001", "S002", "S003"], edgeIds: ["L001", "L002"] },
    ]);
    expect(JSON.stringify(ds)).toBe(original);
    const overlay = applyScenarioOverlay(ds, scenario([{ type: "EXCLUDE_DEPENDENCY", edgeId: "L002", assumptionReason: "x" }]));
    expect(overlay.dependencies.map((item) => item.edge_id)).toEqual(["L001"]);
    expect(overlay.components[0]).not.toBe(ds.components[0]);
  });

  it("preserves omitted fields exactly and allows an explicit null", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    const omitted = applyScenarioOverlay(ds, overrideScenario("L001", { evidence: "Observed" }));
    const nulled = applyScenarioOverlay(ds, overrideScenario("L001", { contractType: null }));
    expect(omitted.dependencies[0]).toMatchObject({ strength: "Hard", evidence: "Observed", contract_type: "Event" });
    expect(nulled.dependencies[0]).toMatchObject({ strength: "Hard", evidence: "Confirmed", contract_type: null });
  });

  it("produces an empty delta for an unchanged assumption", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    const result = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { strength: "Hard" }));
    expect(result.delta).toMatchObject({
      added: [],
      removed: [],
      riskChanges: [],
      pathChanges: [],
      affectedSetChanged: false,
      anyRiskChanged: false,
      anyPathChanged: false,
    });
  });

  it("compares result summaries exactly from non-root impacts", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "API", "Soft", "Confirmed"),
    ]);
    const baseline = createImpactEngine(ds).analyzeChange("CH001");
    const result = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L002", { strength: "Hard" }));
    expect(result.delta.before).toEqual({
      totalAffected: 2,
      high: 1,
      degraded: 1,
      uncertain: 0,
      maxHopCount: 2,
    });
    expect(result.delta.after).toEqual({
      totalAffected: 2,
      high: 2,
      degraded: 0,
      uncertain: 0,
      maxHopCount: 2,
    });
    expect(compareImpactResults(baseline, result.counterfactual)).toEqual(result.delta);
  });

  it("rejects unknown edges, duplicates, contradictions, and empty operations", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    expect(() => validateScenario(ds, scenario([{ type: "EXCLUDE_DEPENDENCY", edgeId: "L999", assumptionReason: "x" }]))).toThrowError(ScenarioValidationError);
    expect(() => validateScenario(ds, scenario([
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L001", assumptionReason: "x" },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "y", overrides: { strength: "Hard" } },
    ]))).toThrowError(ScenarioValidationError);
    expect(() => validateScenario(ds, scenario([]))).toThrowError(ScenarioValidationError);
  });

  it("rejects malformed scenario schemas and blank fields", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    expect(() => validateScenario(ds, { scenarioId: "", title: "x", description: "y", operations: [] })).toThrowError(ScenarioValidationError);
    expect(() => validateScenario(ds, scenario([{ type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "x", overrides: {} }]))).toThrowError(ScenarioValidationError);
    expect(() => validateScenario(ds, scenario([{ type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "x", overrides: { strength: "Nope" } } as never]))).toThrowError(ScenarioValidationError);
    expect(() => validateScenario(ds, { ...scenario([{ type: "EXCLUDE_DEPENDENCY", edgeId: "L001", assumptionReason: "x" }]), extra: true })).toThrowError(ScenarioValidationError);
    expect(() => validateScenario(ds, scenario([{ type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "x", providerId: "S999", overrides: { strength: "Hard" } } as never]))).toThrowError(ScenarioValidationError);
  });

  it("normalizes operation order and returns fresh assumption objects", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred"),
      dependency("L002", "S003", "S001", "Event", "Unknown", "Inferred"),
    ]);
    const first = scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "b", overrides: { strength: "Hard" } },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "a", overrides: { strength: "Hard" } },
    ]);
    const second = scenario([...first.operations].reverse());
    const a = createCounterfactualEngine(ds).evaluate("CH001", first);
    const b = createCounterfactualEngine(ds).evaluate("CH001", second);
    expect(a.counterfactual).toEqual(b.counterfactual);
    expect(a.assumptions.map((item) => item.edgeId)).toEqual(["L001", "L002"]);
    expect(a.assumptions).not.toBe(first.operations);
  });

  it("rejects an unknown change and leaves the dataset unchanged on failure", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]);
    const original = JSON.stringify(ds);
    expect(() => createCounterfactualEngine(ds).evaluate("MISSING", overrideScenario("L001", { strength: "Soft" }))).toThrowError(AegisError);
    expect(() => createCounterfactualEngine(ds).evaluate("CH001", scenario([{ type: "EXCLUDE_DEPENDENCY", edgeId: "L999", assumptionReason: "x" }]))).toThrowError(ScenarioValidationError);
    expect(JSON.stringify(ds)).toBe(original);
  });
});

describe("isolation, telemetry, and deterministic reports", () => {
  it("does not mutate a frozen dataset and leaves official baseline results unchanged", () => {
    const ds = freeze(dataset([dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred")]));
    const baselineBefore = JSON.stringify(createImpactEngine(ds).analyzeChange("CH001"));
    const frontier = createUncertaintyFrontier(ds).analyzeChange("CH001");
    const result = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { strength: "Hard", evidence: "Confirmed" }));
    expect(frontier.baseline).toEqual(result.baseline);
    expect(JSON.stringify(createImpactEngine(ds).analyzeChange("CH001"))).toBe(baselineBefore);
    expect(ds.dependencies[0]?.strength).toBe("Unknown");
    expect(classifyEdgeRisk(ds.dependencies[0]!)).toBe("Uncertain");
  });

  it("keeps telemetry coverage from changing risk or scenario output", () => {
    const deps = [dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred")];
    const without = dataset(deps);
    const withTelemetry = dataset(deps, "Event incompatible", [observation("O001", "S002", "S001")]);
    const a = createUncertaintyFrontier(without).analyzeChange("CH001");
    const b = createUncertaintyFrontier(withTelemetry).analyzeChange("CH001");
    expect(a.baseline).toEqual(b.baseline);
    expect(a.frontier[0]?.outcome).toBe(b.frontier[0]?.outcome);
    expect(a.frontier[0]?.telemetry.observationCount).toBe(0);
    expect(b.frontier[0]?.telemetry.observationCount).toBe(1);
    expect(JSON.stringify(a.frontier[0]?.promotion?.counterfactual)).toBe(JSON.stringify(b.frontier[0]?.promotion?.counterfactual));
  });

  it("is deterministic and renders deterministic hypothetical Markdown", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", "Unknown", "Inferred")]);
    const a = createUncertaintyFrontier(ds).analyzeChange("CH001");
    const b = createUncertaintyFrontier(ds).analyzeChange("CH001");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const markdown = renderUncertaintyFrontierMarkdown(a);
    expect(markdown).toContain("Hypothetical single-edge promotion analysis");
    expect(markdown).toContain("L001");
    expect(markdown).toContain("DECLARED_NOT_OBSERVED_IN_SAMPLE");
    expect(markdown.endsWith("\n")).toBe(true);
    const cf = createCounterfactualEngine(ds).evaluate("CH001", overrideScenario("L001", { strength: "Hard", evidence: "Confirmed" }));
    const cfMarkdown = renderCounterfactualMarkdown(cf);
    expect(cfMarkdown).toContain("HYPOTHETICAL");
    expect(cfMarkdown).toContain("S002");
    expect(renderCounterfactualMarkdown(cf)).toBe(cfMarkdown);
  });

  it("accepts only a validated scenario object at the parse boundary", () => {
    const parsed = parseCounterfactualScenario({
      scenarioId: "S1",
      title: "T",
      description: "D",
      operations: [{ type: "EXCLUDE_DEPENDENCY", edgeId: "L1", assumptionReason: "R" }],
    });
    expect(parsed.operations[0]?.edgeId).toBe("L1");
  });
});

describe("report and reason coverage", () => {
  it("names missing strength and missing evidence separately", () => {
    const ds = dataset([dependency("L001", "S002", "S001", "Event", null, null)]);
    const result = createUncertaintyFrontier(ds).analyzeChange("CH001");
    expect(result.frontier[0]?.uncertaintyReasons).toEqual(["MISSING_STRENGTH", "MISSING_EVIDENCE"]);
    expect(renderUncertaintyFrontierMarkdown(result)).toContain("MISSING_STRENGTH, MISSING_EVIDENCE");
  });

  it("renders added, removed, contract, and exclusion assumptions", () => {
    const ds = dataset([
      dependency("L001", "S002", "S001", "Data", "Hard", "Confirmed"),
      dependency("L002", "S003", "S001", "Event", "Hard", "Confirmed"),
    ]);
    const result = createCounterfactualEngine(ds).evaluate("CH001", scenario([
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "contract | assumption", overrides: { contractType: "Event" } },
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L002", assumptionReason: "exclude | assumption" },
    ]));
    expect(result.delta.added.map((item) => item.componentId)).toEqual(["S002"]);
    expect(result.delta.removed.map((item) => item.componentId)).toEqual(["S003"]);
    const markdown = renderCounterfactualMarkdown(result);
    expect(markdown).toContain("Added impacts:");
    expect(markdown).toContain("Removed impacts:");
    expect(markdown).toContain("contractType=Event");
    expect(markdown).toContain("contract \\| assumption");
    expect(markdown).toContain("exclude \\| assumption");
  });

  it("renders a path change and an empty frontier section", () => {
    const pathDataset = dataset([
      dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
      dependency("L002", "S003", "S001", "Event", "Unknown", "Inferred"),
      dependency("L003", "S003", "S002", "API", "Hard", "Confirmed"),
    ]);
    const pathResult = createCounterfactualEngine(pathDataset).evaluate("CH001", overrideScenario("L002", { strength: "Hard", evidence: "Confirmed" }));
    const markdown = renderCounterfactualMarkdown(pathResult);
    expect(markdown).toContain("Path changes:");
    expect(markdown).toContain("L001 -> L003 => L002");
    const empty = analyzeViaSensitivity(dataset([dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed")]), "CH001");
    expect(renderUncertaintyFrontierMarkdown(empty)).toContain("No single-edge promotion changed");
  });

  it("sorts independent scenario operations by edge ID", () => {
    const sorted = sortScenarioOperations([
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L002", assumptionReason: "b" },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "a", overrides: { strength: "Hard" } },
    ]);
    expect(sorted.map((operation) => operation.edgeId)).toEqual(["L001", "L002"]);
  });
});
