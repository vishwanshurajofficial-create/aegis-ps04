import { describe, expect, it } from "vitest";
import { classifyEdgeRisk, validateDataset } from "../src/index.js";
import { analyze, impactRows, makeDataset } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

function oneEdge(strength: "Hard" | "Soft" | "Unknown" | null, evidence: "Confirmed" | "Observed" | "Inferred" | null) {
  return makeDataset({
    components: components("S001", "S002"),
    dependencies: [dependency("L001", "S002", "S001", "API", strength, evidence)],
    changes: [change("CH001", "S001")],
  });
}

describe("missing and unknown values", () => {
  it("treats missing strength as Uncertain, not safe", () => {
    expect(impactRows(analyze(oneEdge(null, "Confirmed"), "CH001"))).toEqual(["S002|Uncertain|1"]);
  });

  it("treats missing evidence as Uncertain", () => {
    expect(impactRows(analyze(oneEdge("Hard", null), "CH001"))).toEqual(["S002|Uncertain|1"]);
  });

  it("treats Unknown strength as Uncertain", () => {
    expect(impactRows(analyze(oneEdge("Unknown", "Confirmed"), "CH001"))).toEqual(["S002|Uncertain|1"]);
  });

  it("treats Inferred evidence as Uncertain", () => {
    expect(impactRows(analyze(oneEdge("Soft", "Inferred"), "CH001"))).toEqual(["S002|Uncertain|1"]);
  });

  it("excludes a blank first-hop contract for an incompatible change", () => {
    const dataset = makeDataset({
      components: components("S001", "S002"),
      dependencies: [dependency("L001", "S002", "S001", null, "Hard", "Confirmed")],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    expect(analyze(dataset, "CH001").impacts).toEqual([]);
  });

  it("allows a blank contract downstream", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", null, "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    expect(analyze(dataset, "CH001").impacts.map((entry) => entry.componentId)).toEqual(["S002", "S003"]);
  });

  it("normalizes raw blanks and then classifies them as Uncertain", () => {
    const dataset = validateDataset({
      components: [
        { component_id: "S001", name: "Root", domain: "Platform", type: "API", criticality: "Tier 1" },
        { component_id: "S002", name: "Consumer", domain: "Platform", type: "API", criticality: "Tier 1" },
      ],
      dependencies: [
        {
          edge_id: "L001",
          consumer_id: "S002",
          provider_id: "S001",
          contract_type: " ",
          strength: "",
        },
      ],
      changes: [
        {
          change_id: "CH001",
          component_id: "S001",
          change_type: "Unavailable",
          description: "x",
          urgency: "Planned",
        },
      ],
      rules: [
        { rule: "R1", description: "d" },
        { rule: "R2", description: "d" },
        { rule: "R3", description: "d" },
        { rule: "R4", description: "d" },
        { rule: "R5", description: "d" },
        { rule: "R6", description: "d" },
      ],
    });
    expect(dataset.components[0]?.version).toBeNull();
    expect(dataset.dependencies[0]?.contract_type).toBeNull();
    expect(dataset.dependencies[0]?.strength).toBeNull();
    expect(dataset.dependencies[0]?.evidence).toBeNull();
    const edge = dataset.dependencies[0];
    if (edge === undefined) throw new Error("fixture edge missing");
    expect(classifyEdgeRisk(edge)).toBe("Uncertain");
  });
});
