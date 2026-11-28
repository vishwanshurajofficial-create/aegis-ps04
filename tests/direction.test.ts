import { describe, expect, it } from "vitest";
import { analyze, makeDataset } from "./fixtures/dataset.js";
import { components, component } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

function fixture() {
  return makeDataset({
    components: components("S001", "S002", "S003"),
    dependencies: [
      dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "Event", "Hard", "Confirmed"),
    ],
    changes: [change("CH001", "S001"), change("CH002", "S002"), change("CH003", "S003")],
  });
}

describe("R1 dependency direction", () => {
  it("exposes the consumer when the provider changes", () => {
    const result = analyze(fixture(), "CH001");
    expect(result.impacts.map((impact) => [impact.componentId, impact.risk, impact.hopCount])).toEqual([
      ["S002", "High", 1],
      ["S003", "High", 2],
    ]);
  });

  it("does not automatically propagate in reverse", () => {
    const result = analyze(fixture(), "CH002");
    expect(result.impacts.map((impact) => impact.componentId)).toEqual(["S003"]);
    expect(result.impacts[0]?.componentIds).toEqual(["S002", "S003"]);
  });

  it("propagates multi-hop in provider-to-consumer order only", () => {
    const result = analyze(fixture(), "CH003");
    expect(result.impacts).toEqual([]);
    expect(result.summary).toEqual({
      totalAffected: 0,
      high: 0,
      degraded: 0,
      uncertain: 0,
      maxHopCount: 0,
    });
  });

  it("preserves consumer/provider relationships in returned path evidence", () => {
    const result = analyze(fixture(), "CH001");
    const entry = result.impacts[1];
    expect(entry?.componentIds).toEqual(["S001", "S002", "S003"]);
    expect(entry?.pathDependencies.map((edge) => [edge.provider_id, edge.consumer_id])).toEqual([
      ["S001", "S002"],
      ["S002", "S003"],
    ]);
  });

  it("keeps metadata-only fields out of direction decisions", () => {
    const base = fixture();
    const tier0 = makeDataset({
      components: [
        component("S001", { criticality: "Tier 0", owner: "Team A" }),
        component("S002", { criticality: "Tier 0", owner: "Team A" }),
        component("S003", { criticality: "Tier 0", owner: "Team A" }),
      ],
      dependencies: [...base.dependencies],
      changes: [...base.changes],
    });
    expect(analyze(tier0, "CH001")).toEqual(analyze(base, "CH001"));
  });
});
