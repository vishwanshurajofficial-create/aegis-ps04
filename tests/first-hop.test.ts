import { describe, expect, it } from "vitest";
import { analyze, makeDataset } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";

function contractFixture() {
  return makeDataset({
    components: components("S001", "S002", "S003", "S004", "S005", "S006"),
    dependencies: [
      dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      dependency("L002", "S003", "S001", "Data", "Hard", "Confirmed"),
      dependency("L003", "S004", "S001", "Event", "Hard", "Confirmed"),
      dependency("L004", "S005", "S001", "Auth", "Hard", "Confirmed"),
      dependency("L005", "S006", "S001", null, "Hard", "Confirmed"),
    ],
    changes: [
      change("CH001", "S001", "API incompatible"),
      change("CH002", "S001", "Event incompatible"),
      change("CH003", "S001", "Auth incompatible"),
      change("CH004", "S001", "Schema incompatible"),
      change("CH005", "S001", "Data incompatible"),
      change("CH006", "S001", "Unavailable"),
    ],
  });
}

const ids = (changeId: string): string[] =>
  analyze(contractFixture(), changeId).impacts.map((impact) => impact.componentId);

describe("R2 first-hop contract matching", () => {
  it("matches API incompatible to API only", () => {
    expect(ids("CH001")).toEqual(["S002"]);
  });

  it("matches Event incompatible to Event only", () => {
    expect(ids("CH002")).toEqual(["S004"]);
  });

  it("matches Auth incompatible to Auth only", () => {
    expect(ids("CH003")).toEqual(["S005"]);
  });

  it("maps Schema incompatible to Data", () => {
    expect(ids("CH004")).toEqual(["S003"]);
  });

  it("maps the authorized Data incompatible alias to Data", () => {
    expect(ids("CH005")).toEqual(["S003"]);
  });

  it("allows every first-hop contract type for Unavailable", () => {
    expect(ids("CH006")).toEqual(["S002", "S003", "S004", "S005", "S006"]);
  });

  it("excludes a blank first-hop contract for incompatible changes", () => {
    expect(ids("CH001")).not.toContain("S006");
    expect(ids("CH004")).not.toContain("S006");
  });

  it("keeps the matched edge risk classification on hop one", () => {
    expect(analyze(contractFixture(), "CH004").impacts[0]?.risk).toBe("High");
  });

  it("does not reapply the first-hop filter once a hop has been taken", () => {
    const dataset = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "Event", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "API incompatible")],
    });
    const result = analyze(dataset, "CH001");
    expect(result.impacts.map((impact) => [impact.componentId, impact.hopCount])).toEqual([
      ["S002", 1],
      ["S003", 2],
    ]);
  });
});
