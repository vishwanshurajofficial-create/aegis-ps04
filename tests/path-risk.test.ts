import { describe, expect, it } from "vitest";
import { analyze, makeDataset, type DatasetInput } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

function build(input: Omit<DatasetInput, "changes">) {
  return makeDataset({ ...input, changes: [change("CH001", "S001")] });
}

function row(dataset: ReturnType<typeof build>, componentId: string) {
  const entry = analyze(dataset, "CH001").impacts.find((impact) => impact.componentId === componentId);
  if (entry === undefined) throw new Error("missing impact " + componentId);
  return entry;
}

describe("R5 path risk and strongest-path selection", () => {
  it("keeps an all-High chain High", () => {
    const dataset = build({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "Event", "Hard", "Confirmed"),
      ],
    });
    expect(analyze(dataset, "CH001").impacts.map((entry) => [entry.componentId, entry.risk, entry.hopCount])).toEqual([
      ["S002", "High", 1],
      ["S003", "High", 2],
    ]);
  });

  it("takes the weakest edge as the path bottleneck", () => {
    const dataset = build({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "Event", "Soft", "Confirmed"),
      ],
    });
    expect(row(dataset, "S003")).toMatchObject({ risk: "Degraded", hopCount: 2 });
  });

  it("propagates an Uncertain bottleneck", () => {
    const dataset = build({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Soft", "Confirmed"),
        dependency("L002", "S003", "S002", "Event", "Hard", "Inferred"),
      ],
    });
    expect(row(dataset, "S002").risk).toBe("Degraded");
    expect(row(dataset, "S003").risk).toBe("Uncertain");
  });

  it("prefers a stronger alternative path over a shorter weaker one", () => {
    const dataset = build({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Soft", "Confirmed"),
        dependency("L002", "S003", "S001", "Event", "Hard", "Confirmed"),
        dependency("L003", "S002", "S003", "Auth", "Hard", "Confirmed"),
      ],
    });
    const entry = row(dataset, "S002");
    expect(entry).toMatchObject({ risk: "High", hopCount: 2 });
    expect(entry.componentIds).toEqual(["S001", "S003", "S002"]);
    expect(entry.edgeIds).toEqual(["L002", "L003"]);
  });

  it("does not let a weaker alternative override a stronger path", () => {
    const dataset = build({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S001", "Event", "Hard", "Confirmed"),
        dependency("L003", "S002", "S003", "Auth", "Soft", "Confirmed"),
      ],
    });
    const entry = row(dataset, "S002");
    expect(entry).toMatchObject({ risk: "High", hopCount: 1 });
    expect(entry.edgeIds).toEqual(["L001"]);
  });

  it("always reports the changed component as a separate High root", () => {
    const dataset = build({
      components: components("S001", "S002"),
      dependencies: [dependency("L001", "S002", "S001", "API", "Unknown", "Confirmed")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.root).toEqual({
      componentId: "S001",
      risk: "High",
      hopCount: 0,
      componentIds: ["S001"],
      edgeIds: [],
    });
    expect(result.impacts.map((entry) => entry.componentId)).toEqual(["S002"]);
    expect(result.impacts[0]?.risk).toBe("Uncertain");
  });

  it("prefers the shortest of two equal-risk paths", () => {
    const dataset = build({
      components: components("S001", "S002", "S004"),
      dependencies: [
        dependency("L001", "S004", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S002", "S001", "Event", "Hard", "Confirmed"),
        dependency("L003", "S004", "S002", "Auth", "Hard", "Confirmed"),
      ],
    });
    const entry = row(dataset, "S004");
    expect(entry).toMatchObject({ risk: "High", hopCount: 1 });
    expect(entry.edgeIds).toEqual(["L001"]);
  });

  it("breaks equal-length equal-risk ties by lexicographic edge-ID sequence", () => {
    const dataset = build({
      components: components("S001", "S002", "S003", "S004"),
      dependencies: [
        dependency("L010", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L020", "S004", "S002", "Event", "Hard", "Confirmed"),
        dependency("L005", "S003", "S001", "Auth", "Hard", "Confirmed"),
        dependency("L006", "S004", "S003", "Data", "Hard", "Confirmed"),
      ],
    });
    const entry = row(dataset, "S004");
    expect(entry.edgeIds).toEqual(["L005", "L006"]);
    expect(entry.componentIds).toEqual(["S001", "S003", "S004"]);
  });

  it("keeps component paths and edge paths aligned with original dependencies", () => {
    const dataset = build({
      components: components("S001", "S002", "S003", "S004"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S001", "Event", "Soft", "Observed"),
        dependency("L003", "S004", "S002", "Auth", "Hard", "Observed"),
        dependency("L004", "S004", "S003", "Data", "Hard", "Confirmed"),
      ],
    });
    const result = analyze(dataset, "CH001");
    for (const entry of result.impacts) {
      expect(entry.edgeIds).toHaveLength(entry.hopCount);
      expect(entry.componentIds).toHaveLength(entry.hopCount + 1);
      expect(entry.componentIds[0]).toBe("S001");
      expect(entry.componentIds[entry.componentIds.length - 1]).toBe(entry.componentId);
      expect(entry.pathDependencies.map((edge) => edge.edge_id)).toEqual(entry.edgeIds);
      entry.pathDependencies.forEach((edge, index) => {
        expect(edge.provider_id).toBe(entry.componentIds[index]);
        expect(edge.consumer_id).toBe(entry.componentIds[index + 1]);
      });
    }
  });
});
