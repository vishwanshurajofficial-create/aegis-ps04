import { describe, expect, it } from "vitest";
import { analyze, makeDataset } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

describe("R3 subsequent propagation", () => {
  it("exposes every downstream contract type with its own risk", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003", "S004", "S005"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "Event", "Hard", "Confirmed"),
        dependency("L003", "S004", "S003", "Auth", "Soft", "Confirmed"),
        dependency("L004", "S005", "S003", null, "Unknown", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.impacts.map((impact) => [impact.componentId, impact.risk, impact.hopCount])).toEqual([
      ["S002", "High", 1],
      ["S003", "High", 2],
      ["S004", "Degraded", 3],
      ["S005", "Uncertain", 3],
    ]);
  });

  it("allows all known contract types after hop one", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003", "S004", "S005"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "Data", "Hard", "Confirmed"),
        dependency("L003", "S004", "S002", "Event", "Hard", "Confirmed"),
        dependency("L004", "S005", "S002", "Auth", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    expect(analyze(dataset, "CH001").impacts.map((impact) => impact.componentId)).toEqual([
      "S002",
      "S003",
      "S004",
      "S005",
    ]);
  });

  it("allows unknown and blank downstream contract types", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003", "S004"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", null, "Hard", "Confirmed"),
        dependency("L003", "S004", "S003", "Auth", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    expect(analyze(dataset, "CH001").impacts.map((impact) => impact.componentId)).toEqual([
      "S002",
      "S003",
      "S004",
    ]);
  });

  it("preserves R3 when a cycle returns to the root in the downstream state", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S001", "S002", "Event", "Hard", "Confirmed"),
        dependency("L003", "S003", "S001", "Auth", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.impacts.map((impact) => [impact.componentId, impact.hopCount])).toEqual([
      ["S002", 1],
      ["S003", 3],
    ]);
    expect(result.impacts[1]?.componentIds).toEqual(["S001", "S002", "S001", "S003"]);
    expect(result.root.componentId).toBe("S001");
  });
});
