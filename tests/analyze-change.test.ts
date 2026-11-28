import { describe, expect, it } from "vitest";
import { createImpactEngine, type Dataset } from "../src/index.js";
import { analyze, expectAegisError, impactIds, makeDataset } from "./fixtures/dataset.js";
import { component, components } from "./fixtures/components.js";
import { dependency, reciprocalCycleFixtures } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

function fixture() {
  return makeDataset({
    components: components("S001", "S002", "S003"),
    dependencies: [
      dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "Event", "Soft", "Confirmed"),
    ],
    changes: [change("CH001", "S001", "API incompatible", "Emergency")],
  });
}

describe("public engine API", () => {
  it("returns the exact documented result shape", () => {
    const result = analyze(fixture(), "CH001");
    expect(result).toEqual({
      changeId: "CH001",
      root: {
        componentId: "S001",
        risk: "High",
        hopCount: 0,
        componentIds: ["S001"],
        edgeIds: [],
      },
      impacts: [
        {
          componentId: "S002",
          risk: "High",
          hopCount: 1,
          componentIds: ["S001", "S002"],
          edgeIds: ["L001"],
          pathDependencies: [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
        },
        {
          componentId: "S003",
          risk: "Degraded",
          hopCount: 2,
          componentIds: ["S001", "S002", "S003"],
          edgeIds: ["L001", "L002"],
          pathDependencies: [
            dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
            dependency("L002", "S003", "S002", "Event", "Soft", "Confirmed"),
          ],
        },
      ],
      summary: {
        totalAffected: 2,
        high: 1,
        degraded: 1,
        uncertain: 0,
        maxHopCount: 2,
      },
      semantics: {
        direction: "provider-to-consumer",
        pathRule: "weakest-edge",
        alternativePathRule: "strongest-path-wins",
        outagePrediction: false,
      },
    });
  });

  it("sorts impacts lexicographically by component ID regardless of discovery order", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S009"),
      dependencies: [
        dependency("L001", "S009", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S002", "S001", "API", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001")],
    });
    expect(impactIds(analyze(dataset, "CH001"))).toEqual(["S002", "S009"]);
  });

  it("keeps the root out of impacts and totals, including through cycles", () => {
    const dataset = makeDataset({
      components: components("S032", "S037"),
      dependencies: reciprocalCycleFixtures().slice(0, 2),
      changes: [change("CH001", "S032")],
    });
    const result = analyze(dataset, "CH001");
    expect(impactIds(result)).toEqual(["S037"]);
    expect(result.summary.totalAffected).toBe(1);
    expect(result.root.risk).toBe("High");
  });

  it("reports every affected component exactly once and keeps totals consistent", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003", "S004"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S001", "API", "Hard", "Confirmed"),
        dependency("L003", "S004", "S002", "Event", "Hard", "Confirmed"),
        dependency("L004", "S004", "S003", "Event", "Soft", "Confirmed"),
      ],
      changes: [change("CH001", "S001")],
    });
    const result = analyze(dataset, "CH001");
    expect(new Set(impactIds(result)).size).toBe(result.impacts.length);
    expect(result.summary.totalAffected).toBe(result.impacts.length);
    expect(result.summary.high + result.summary.degraded + result.summary.uncertain).toBe(
      result.summary.totalAffected,
    );
    expect(result.summary.maxHopCount).toBe(2);
  });

  it("rejects an unknown change ID", () => {
    const error = expectAegisError(() => analyze(fixture(), "CH999"), "UNKNOWN_CHANGE");
    expect(error.entity).toBe("Change");
    expect(error.recordId).toBe("CH999");
  });

  it("defends against a forged dataset whose change root does not exist", () => {
    const source = fixture();
    const forged: Dataset = {
      ...source,
      components: source.components.filter((item) => item.component_id !== "S001"),
    };
    const error = expectAegisError(
      () => createImpactEngine(forged).analyzeChange("CH001"),
      "UNKNOWN_COMPONENT",
    );
    expect(error.field).toBe("component_id");
  });

  it("reuses one engine instance deterministically", () => {
    const dataset = makeDataset({
      components: components("S001", "S002"),
      dependencies: [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      changes: [change("CH001", "S001"), change("CH002", "S002")],
    });
    const engine = createImpactEngine(dataset);
    const first = engine.analyzeChange("CH001");
    const second = engine.analyzeChange("CH001");
    const other = engine.analyzeChange("CH002");
    expect(second).toEqual(first);
    expect(impactIds(other)).toEqual([]);
    expect(first.impacts).toHaveLength(1);
  });

  it("is JSON-serializable without losing structure", () => {
    const result = analyze(fixture(), "CH001");
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it("exposes metadata without using it in the result", () => {
    const dataset = makeDataset({
      components: [
        component("S001", { criticality: "Tier 0", owner: "Team A", version: "1.0.0" }),
        component("S002", { criticality: "Tier 2", owner: "Team F", version: null }),
      ],
      dependencies: [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      changes: [change("CH001", "S001", "Unavailable", "Emergency")],
    });
    const result = analyze(dataset, "CH001");
    expect(JSON.stringify(result)).not.toContain("Tier");
    expect(JSON.stringify(result)).not.toContain("Team");
  });
});
