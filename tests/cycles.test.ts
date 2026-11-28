import { describe, expect, it } from "vitest";
import { analyze, impactIds, makeDataset } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency, reciprocalCycleFixtures } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

describe("R3 cycle semantics", () => {
  it("terminates a two-node reciprocal cycle using the supplied S032/S037 IDs", () => {
    const dataset = makeDataset({
      components: components("S032", "S037"),
      dependencies: reciprocalCycleFixtures().slice(0, 2),
      changes: [change("CH001", "S032")],
    });
    const result = analyze(dataset, "CH001");
    expect(impactIds(result)).toEqual(["S037"]);
    expect(result.impacts[0]).toMatchObject({ risk: "High", hopCount: 1 });
    expect(result.root.componentId).toBe("S032");
  });

  it("terminates the second reciprocal cycle using the supplied S042/S047 IDs", () => {
    const dataset = makeDataset({
      components: components("S042", "S047"),
      dependencies: reciprocalCycleFixtures().slice(2),
      changes: [change("CH001", "S042")],
    });
    const result = analyze(dataset, "CH001");
    expect(impactIds(result)).toEqual(["S047"]);
    expect(result.impacts[0]).toMatchObject({ risk: "High", hopCount: 1 });
  });

  it("handles a multi-node cycle exactly once per component", () => {
    const dataset = makeDataset({
      components: components("S010", "S011", "S012"),
      dependencies: [
        dependency("L101", "S011", "S010", "API", "Hard", "Confirmed"),
        dependency("L102", "S012", "S011", "Event", "Hard", "Confirmed"),
        dependency("L103", "S010", "S012", "Auth", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S010")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.impacts.map((entry) => [entry.componentId, entry.hopCount])).toEqual([
      ["S011", 1],
      ["S012", 2],
    ]);
    expect(new Set(impactIds(result)).size).toBe(result.impacts.length);
    expect(impactIds(result)).not.toContain("S010");
  });

  it("handles a self-loop without producing an impact", () => {
    const dataset = makeDataset({
      components: components("S020"),
      dependencies: [dependency("L104", "S020", "S020", "API", "Hard", "Confirmed")],
      changes: [change("CH001", "S020")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.impacts).toEqual([]);
    expect(result.root.risk).toBe("High");
  });

  it("keeps a valid exit out of a self-loop-bearing node", () => {
    const dataset = makeDataset({
      components: components("S020", "S023"),
      dependencies: [
        dependency("L104", "S020", "S020", "API", "Hard", "Confirmed"),
        dependency("L105", "S023", "S020", "API", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S020")],
    });
    expect(analyze(dataset, "CH001").impacts.map((entry) => [entry.componentId, entry.hopCount])).toEqual([
      ["S023", 1],
    ]);
  });

  it("keeps a valid exit out of a reciprocal cycle", () => {
    const dataset = makeDataset({
      components: components("S030", "S031", "S032"),
      dependencies: [
        dependency("L110", "S031", "S030", "API", "Hard", "Confirmed"),
        dependency("L111", "S030", "S031", "API", "Hard", "Confirmed"),
        dependency("L112", "S032", "S031", "Event", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S030")],
    });
    expect(analyze(dataset, "CH001").impacts.map((entry) => [entry.componentId, entry.hopCount])).toEqual([
      ["S031", 1],
      ["S032", 2],
    ]);
  });

  it("keeps per-path risk levels across a cycle", () => {
    const dataset = makeDataset({
      components: components("S040", "S041", "S042"),
      dependencies: [
        dependency("L120", "S041", "S040", "API", "Hard", "Confirmed"),
        dependency("L121", "S040", "S041", "Event", "Soft", "Confirmed"),
        dependency("L122", "S042", "S041", "Auth", "Soft", "Confirmed"),
      ],
      changes: [change("CH001", "S040")],
    });
    expect(analyze(dataset, "CH001").impacts.map((entry) => [entry.componentId, entry.risk, entry.hopCount])).toEqual([
      ["S041", "High", 1],
      ["S042", "Degraded", 2],
    ]);
  });

  it("re-enters the root in the downstream state to preserve R3", () => {
    const dataset = makeDataset({
      components: components("S050", "S051", "S052"),
      dependencies: [
        dependency("L130", "S051", "S050", "API", "Hard", "Confirmed"),
        dependency("L131", "S050", "S051", "Event", "Hard", "Confirmed"),
        dependency("L132", "S052", "S050", "Auth", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S050", "API incompatible")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.impacts.map((entry) => [entry.componentId, entry.hopCount])).toEqual([
      ["S051", 1],
      ["S052", 3],
    ]);
    expect(impactIds(result)).not.toContain("S050");
  });

  it("terminates a dense cycle with mixed thresholds and no duplicates", () => {
    const dataset = makeDataset({
      components: components("S060", "S061", "S062", "S063"),
      dependencies: [
        dependency("L140", "S061", "S060", "API", "Hard", "Confirmed"),
        dependency("L141", "S062", "S061", "Event", "Soft", "Confirmed"),
        dependency("L142", "S063", "S062", "Auth", "Unknown", "Confirmed"),
        dependency("L143", "S060", "S063", "Data", "Hard", "Confirmed"),
        dependency("L144", "S061", "S061", "API", "Unknown", "Confirmed"),
      ],
      changes: [change("CH001", "S060")],
    });
    const result = analyze(dataset, "CH001");
    expect(new Set(impactIds(result)).size).toBe(result.impacts.length);
    expect(result.impacts.map((entry) => entry.componentId)).toEqual(["S061", "S062", "S063"]);
    expect(result.impacts.map((entry) => entry.risk)).toEqual(["High", "Degraded", "Uncertain"]);
    expect(result.summary.totalAffected).toBe(3);
  });
});
