import { describe, expect, it } from "vitest";
import { analyze, impactIds, makeDataset } from "./fixtures/dataset.js";
import { component, components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";
import { observation } from "./fixtures/telemetry.js";

const topology = () => [
  dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
  dependency("L002", "S003", "S002", "Event", "Soft", "Confirmed"),
];

describe("benchmark isolation", () => {
  it("does not let component criticality alter official risk", () => {
    const low = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: topology(),
      changes: [change("CH001", "S001")],
    });
    const high = makeDataset({
      components: [
        component("S001", { criticality: "Tier 0" }),
        component("S002", { criticality: "Tier 0" }),
        component("S003", { criticality: "Tier 0" }),
      ],
      dependencies: topology(),
      changes: [change("CH001", "S001")],
    });
    expect(analyze(high, "CH001")).toEqual(analyze(low, "CH001"));
  });

  it("does not let ownership metadata alter official risk", () => {
    const base = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: topology(),
      changes: [change("CH001", "S001")],
    });
    const owned = makeDataset({
      components: [
        component("S001", { owner: "Team F" }),
        component("S002", { owner: "Team A" }),
        component("S003", { owner: "Team C" }),
      ],
      dependencies: topology(),
      changes: [change("CH001", "S001")],
    });
    expect(analyze(owned, "CH001")).toEqual(analyze(base, "CH001"));
  });

  it("does not let urgency alter official risk", () => {
    const planned = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: topology(),
      changes: [change("CH001", "S001", "API incompatible", "Planned")],
    });
    const emergency = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: topology(),
      changes: [change("CH001", "S001", "API incompatible", "Emergency")],
    });
    expect(analyze(emergency, "CH001")).toEqual(analyze(planned, "CH001"));
  });

  it("does not let telemetry alter the official prediction", () => {
    const base = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: topology(),
      changes: [change("CH001", "S001")],
    });
    const noisy = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: topology(),
      changes: [change("CH001", "S001")],
      telemetry: [
        observation("OBS001", "S002", "S001", { calls: 9999, status: "Timeout", latency_ms: 5000 }),
        observation("OBS002", "S003", "S002", { calls: 0, status: "Retry", latency_ms: 1 }),
      ],
    });
    expect(analyze(noisy, "CH001")).toEqual(analyze(base, "CH001"));
  });

  it("cannot silently create dependency edges from telemetry", () => {
    const dataset = makeDataset({
      components: components("S001", "S002"),
      dependencies: [],
      changes: [change("CH001", "S001"), change("CH002", "S002")],
      telemetry: [
        observation("OBS001", "S002", "S001"),
        observation("OBS002", "S001", "S002"),
      ],
    });
    expect(impactIds(analyze(dataset, "CH001"))).toEqual([]);
    expect(impactIds(analyze(dataset, "CH002"))).toEqual([]);
  });

  it("cannot create edges even when telemetry names a valid dependency pair", () => {
    const dataset = makeDataset({
      components: components("S001", "S002"),
      dependencies: [],
      changes: [change("CH001", "S001")],
      telemetry: [observation("OBS001", "S002", "S001", { calls: 100, status: "OK" })],
    });
    expect(analyze(dataset, "CH001").summary.totalAffected).toBe(0);
  });
});
