import { describe, expect, it } from "vitest";
import { createImpactEngine, validateDataset, type Dataset } from "../src/index.js";
import { analyze, makeDataset } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";
import { observation } from "./fixtures/telemetry.js";

function dataset(): Dataset {
  return makeDataset({
    components: components("S001", "S002", "S003", "S004", "S005"),
    dependencies: [
      dependency("L004", "S005", "S001", "Auth", "Soft", "Confirmed"),
      dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      dependency("L003", "S004", "S002", "Event", "Soft", "Observed"),
      dependency("L002", "S003", "S001", "Data", "Hard", "Inferred"),
      dependency("L005", "S002", "S003", "Auth", "Hard", "Confirmed"),
    ],
    changes: [change("CH001", "S001", "API incompatible"), change("CH002", "S003")],
    telemetry: [observation("OBS001", "S002", "S001")],
  });
}

describe("deterministic output", () => {
  it("returns deep-equal results across repeated analyses", () => {
    const first = analyze(dataset(), "CH001");
    const second = analyze(dataset(), "CH001");
    expect(second).toEqual(first);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it("returns deep-equal results when the same engine instance is reused", () => {
    const engine = createImpactEngine(dataset());
    const first = engine.analyzeChange("CH001");
    const second = engine.analyzeChange("CH001");
    expect(second).toEqual(first);
  });

  it("is independent of component, dependency, change and rule input order", () => {
    const source = dataset();
    const first = analyze(source, "CH001");
    const permuted = validateDataset({
      components: [...source.components].reverse(),
      dependencies: [...source.dependencies].reverse(),
      changes: [...source.changes].reverse(),
      rules: [...source.rules].reverse(),
      telemetry: [...source.telemetry].reverse(),
    });
    expect(analyze(permuted, "CH001")).toEqual(first);
    expect(JSON.stringify(analyze(permuted, "CH001"))).toBe(JSON.stringify(first));
  });

  it("serializes to stable JSON with identical component sets, risks, paths and summaries", () => {
    const result = analyze(dataset(), "CH002");
    const copy = JSON.parse(JSON.stringify(result)) as unknown;
    expect(copy).toEqual(result);
    expect(result.impacts.map((entry) => entry.componentId)).toEqual(["S002", "S004"]);
    expect(result.summary).toEqual({
      totalAffected: 2,
      high: 1,
      degraded: 1,
      uncertain: 0,
      maxHopCount: 2,
    });
  });
});
