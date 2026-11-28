import { describe, expect, it } from "vitest";
import { buildPracticeReport } from "../src/index.js";
import { analyze, makeDataset } from "./fixtures/dataset.js";

describe("practice report", () => {
  const dataset = makeDataset({
    components: [
      { component_id: "S001", name: "A", domain: "Commerce", type: "API", criticality: "Tier 1", version: null, owner: null },
      { component_id: "S002", name: "B", domain: "Commerce", type: "Worker", criticality: "Tier 1", version: null, owner: null },
      { component_id: "S003", name: "C", domain: "Commerce", type: "Database", criticality: "Tier 2", version: null, owner: null },
    ],
    dependencies: [
      { edge_id: "L001", consumer_id: "S002", provider_id: "S001", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
      { edge_id: "L002", consumer_id: "S001", provider_id: "S002", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
    ],
    changes: [
      { change_id: "CH001", component_id: "S001", change_type: "API incompatible", description: "A changes", urgency: "Planned" },
      { change_id: "CH002", component_id: "S003", change_type: "Unavailable", description: "C stops", urgency: "Emergency" },
    ],
  });

  it("reports affected counts, risk totals, depth, unreachable changes, cycles, and no-consumer components", () => {
    const report = buildPracticeReport(dataset, [
      analyze(dataset, "CH001"),
      analyze(dataset, "CH002"),
    ]);
    expect(report.dataset).toEqual({ components: 3, dependencies: 2, telemetry: 0, changes: 2, rules: 6 });
    expect(report.summary).toMatchObject({
      changes: 2,
      affectedComponents: 1,
      affectedMin: 0,
      affectedMax: 1,
      high: 1,
      degraded: 0,
      uncertain: 0,
      maxHopCount: 1,
      unreachableChangeIds: ["CH002"],
    });
    expect(report.graph.componentsWithoutConsumers).toEqual(["S003"]);
    expect(report.graph.cycles).toEqual([{ componentIds: ["S001", "S002"], edgeIds: ["L001", "L002"] }]);
    expect(report.validation).toEqual({ ok: true, issues: [] });
    expect(report.semantics).toEqual({ officialRiskUsesTelemetry: false, outagePrediction: false });
    expect(report.results.map((result) => result.changeId)).toEqual(["CH001", "CH002"]);
  });

  it("keeps the report deterministic regardless of result input order", () => {
    const first = buildPracticeReport(dataset, [
      analyze(dataset, "CH002"),
      analyze(dataset, "CH001"),
    ]);
    const second = buildPracticeReport(dataset, [
      analyze(dataset, "CH001"),
      analyze(dataset, "CH002"),
    ]);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("handles an empty result set and a self-loop", () => {
    const empty = buildPracticeReport(dataset, []);
    expect(empty.summary).toMatchObject({
      changes: 0,
      affectedComponents: 0,
      affectedMin: 0,
      affectedMax: 0,
      maxHopCount: 0,
      unreachableChangeIds: [],
    });

    const selfLoop = makeDataset({
      components: [
        { component_id: "S001", name: "A", domain: "Commerce", type: "API", criticality: "Tier 1", version: null, owner: null },
      ],
      dependencies: [
        { edge_id: "L001", consumer_id: "S001", provider_id: "S001", contract_type: null, strength: "Hard", evidence: "Confirmed" },
        { edge_id: "L002", consumer_id: "S001", provider_id: "S001", contract_type: null, strength: "Hard", evidence: "Confirmed" },
      ],
      changes: [
        { change_id: "CH001", component_id: "S001", change_type: "Unavailable", description: "A stops", urgency: "Planned" },
      ],
    });
    const report = buildPracticeReport(selfLoop, [analyze(selfLoop, "CH001")]);
    expect(report.graph.cycles).toEqual([{ componentIds: ["S001"], edgeIds: ["L001", "L002"] }]);
    expect(report.graph.componentsWithoutConsumers).toEqual([]);
    expect(report.summary.affectedComponents).toBe(0);
  });

  it("keeps a three-node strongly connected component together", () => {
    const three = makeDataset({
      components: [
        { component_id: "S001", name: "A", domain: "Commerce", type: "API", criticality: "Tier 1", version: null, owner: null },
        { component_id: "S002", name: "B", domain: "Commerce", type: "Worker", criticality: "Tier 1", version: null, owner: null },
        { component_id: "S003", name: "C", domain: "Commerce", type: "Database", criticality: "Tier 1", version: null, owner: null },
      ],
      dependencies: [
        { edge_id: "L001", consumer_id: "S002", provider_id: "S001", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
        { edge_id: "L002", consumer_id: "S003", provider_id: "S002", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
        { edge_id: "L003", consumer_id: "S001", provider_id: "S003", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
      ],
      changes: [
        { change_id: "CH001", component_id: "S001", change_type: "Unavailable", description: "A stops", urgency: "Planned" },
      ],
    });
    const report = buildPracticeReport(three, [analyze(three, "CH001")]);
    expect(report.graph.cycles).toEqual([
      { componentIds: ["S001", "S002", "S003"], edgeIds: ["L001", "L002", "L003"] },
    ]);
  });

});