import { describe, expect, it } from "vitest";
import { AegisError, validateDataset } from "../src/index.js";
import { expectAegisError } from "./fixtures/dataset.js";
import { suppliedRules } from "./fixtures/rules.js";
import { observation } from "./fixtures/telemetry.js";

function rawComponent(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    component_id: id,
    name: "Component " + id,
    domain: "Platform",
    type: "API",
    criticality: "Tier 1",
    version: null,
    owner: null,
    ...overrides,
  };
}

function rawDependency(
  edgeId: string,
  consumerId: string,
  providerId: string,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    edge_id: edgeId,
    consumer_id: consumerId,
    provider_id: providerId,
    contract_type: "API",
    strength: "Hard",
    evidence: "Confirmed",
    ...overrides,
  };
}

function rawChange(changeId: string, componentId: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    change_id: changeId,
    component_id: componentId,
    change_type: "Unavailable",
    description: "Fixture change",
    urgency: "Planned",
    ...overrides,
  };
}

function base(): Record<string, unknown> {
  return {
    components: [rawComponent("S001"), rawComponent("S002")],
    dependencies: [rawDependency("L001", "S002", "S001")],
    changes: [rawChange("CH001", "S001")],
    rules: suppliedRules(),
  };
}

describe("dataset validation and integrity", () => {
  it("accepts a valid dataset without dropping records", () => {
    const input = base();
    (input as { telemetry: unknown }).telemetry = [
      observation("OBS001", "S002", "S001"),
      observation("OBS002", "S001", "S002", { status: "Timeout", calls: 0, latency_ms: 0 }),
    ];
    const result = validateDataset(input);
    expect(result.components).toHaveLength(2);
    expect(result.dependencies).toHaveLength(1);
    expect(result.changes).toHaveLength(1);
    expect(result.rules).toHaveLength(6);
    expect(result.telemetry).toHaveLength(2);
  });

  it("rejects duplicate component IDs", () => {
    const input = base();
    (input as { components: unknown[] }).components = [rawComponent("S001"), rawComponent("S001")];
    expect(expectAegisError(() => validateDataset(input), "DUPLICATE_COMPONENT_ID").field).toBe("component_id");
  });

  it("rejects duplicate edge IDs", () => {
    const input = base();
    (input as { dependencies: unknown[] }).dependencies = [
      rawDependency("L001", "S002", "S001"),
      rawDependency("L001", "S001", "S002"),
    ];
    expect(expectAegisError(() => validateDataset(input), "DUPLICATE_EDGE_ID").recordId).toBe("L001");
  });

  it("rejects duplicate change IDs", () => {
    const input = base();
    (input as { changes: unknown[] }).changes = [rawChange("CH001", "S001"), rawChange("CH001", "S002")];
    expect(expectAegisError(() => validateDataset(input), "DUPLICATE_CHANGE_ID").recordId).toBe("CH001");
  });

  it("rejects duplicate telemetry observation IDs", () => {
    const input = base();
    (input as { telemetry: unknown[] }).telemetry = [
      observation("OBS001", "S002", "S001"),
      observation("OBS001", "S001", "S002"),
    ];
    const error = expectAegisError(() => validateDataset(input), "DUPLICATE_OBSERVATION_ID");
    expect(error.entity).toBe("Telemetry");
    expect(error.recordId).toBe("OBS001");
  });

  it("rejects an unknown dependency provider endpoint", () => {
    const input = base();
    (input as { dependencies: unknown[] }).dependencies = [rawDependency("L001", "S002", "S999")];
    const error = expectAegisError(() => validateDataset(input), "UNKNOWN_DEPENDENCY_ENDPOINT");
    expect(error.field).toBe("provider_id");
    expect(error.message).toContain("S999");
  });

  it("rejects an unknown dependency consumer endpoint", () => {
    const input = base();
    (input as { dependencies: unknown[] }).dependencies = [rawDependency("L001", "S999", "S001")];
    expect(expectAegisError(() => validateDataset(input), "UNKNOWN_DEPENDENCY_ENDPOINT").field).toBe("consumer_id");
  });

  it("rejects an unknown change component", () => {
    const input = base();
    (input as { changes: unknown[] }).changes = [rawChange("CH001", "S999")];
    expect(expectAegisError(() => validateDataset(input), "UNKNOWN_COMPONENT").entity).toBe("Change");
  });

  it("rejects a missing required rule", () => {
    const input = base();
    (input as { rules: unknown }).rules = suppliedRules().filter((rule) => rule.rule !== "R6");
    expect(expectAegisError(() => validateDataset(input), "MISSING_RULE").message).toContain("R6");
  });

  it("rejects a duplicate rule", () => {
    const input = base();
    const rules = suppliedRules();
    const first = rules[0];
    if (first === undefined) throw new Error("unreachable");
    (input as { rules: unknown }).rules = [...rules, first];
    expect(expectAegisError(() => validateDataset(input), "DUPLICATE_RULE").recordId).toBe("R1");
  });

  it("rejects invalid enum values with field context", () => {
    const input = base();
    (input as { components: unknown[] }).components = [rawComponent("S001", { domain: "NotADomain" }), rawComponent("S002")];
    const error = expectAegisError(() => validateDataset(input), "INVALID_ENUM");
    expect(error.entity).toBe("Component");
    expect(error.field).toBe("domain");
  });

  it("rejects invalid change type and urgency enums", () => {
    const badType = base();
    (badType as { changes: unknown[] }).changes = [rawChange("CH001", "S001", { change_type: "API breaking" })];
    expect(expectAegisError(() => validateDataset(badType), "INVALID_ENUM").field).toBe("change_type");

    const badUrgency = base();
    (badUrgency as { changes: unknown[] }).changes = [rawChange("CH001", "S001", { urgency: "ASAP" })];
    expect(expectAegisError(() => validateDataset(badUrgency), "INVALID_ENUM").field).toBe("urgency");
  });

  it("rejects an invalid strength enum", () => {
    const input = base();
    (input as { dependencies: unknown[] }).dependencies = [
      rawDependency("L001", "S002", "S001", { strength: "Very Hard" }),
    ];
    expect(expectAegisError(() => validateDataset(input), "INVALID_ENUM").field).toBe("strength");
  });

  it("rejects an unknown rule identifier", () => {
    const input = base();
    (input as { rules: unknown }).rules = [...suppliedRules(), { rule: "R7", description: "extra" }];
    expect(expectAegisError(() => validateDataset(input), "INVALID_ENUM").field).toBe("rule");
  });

  it("rejects malformed records with entity and field information", () => {
    const input = base();
    (input as { components: unknown[] }).components = [
      { component_id: "S001", domain: "Platform", type: "API", criticality: "Tier 1", version: null, owner: null },
      rawComponent("S002"),
    ];
    const error = expectAegisError(() => validateDataset(input), "INVALID_RECORD");
    expect(error.entity).toBe("Component");
    expect(error.field).toBe("name");
    expect(error.message).toContain("S001");
  });

  it("rejects malformed telemetry timestamps", () => {
    for (const timestamp of ["2026-13-01 10:00:00", "2026-02-30 10:00:00", "2026-11-28T10:00:00"]) {
      const input = base();
      (input as { telemetry: unknown[] }).telemetry = [
        observation("OBS001", "S002", "S001", { timestamp }),
      ];
      expect(expectAegisError(() => validateDataset(input), "INVALID_RECORD").field).toBe("timestamp");
    }
  });

  it("accepts a valid leap-day IST timestamp", () => {
    const input = base();
    (input as { telemetry: unknown[] }).telemetry = [
      observation("OBS001", "S002", "S001", { timestamp: "2024-02-29 23:59:59" }),
    ];
    expect(validateDataset(input).telemetry[0]?.timestamp).toBe("2024-02-29 23:59:59");
  });

  it("rejects negative telemetry calls and latency", () => {
    const calls = base();
    (calls as { telemetry: unknown[] }).telemetry = [
      observation("OBS001", "S002", "S001", { calls: -1 }),
    ];
    expect(expectAegisError(() => validateDataset(calls), "INVALID_RECORD").field).toBe("calls");

    const latency = base();
    (latency as { telemetry: unknown[] }).telemetry = [
      observation("OBS001", "S002", "S001", { latency_ms: -5 }),
    ];
    expect(expectAegisError(() => validateDataset(latency), "INVALID_RECORD").field).toBe("latency_ms");
  });

  it("rejects unknown telemetry component endpoints", () => {
    const input = base();
    (input as { telemetry: unknown[] }).telemetry = [
      observation("OBS001", "S999", "S001"),
    ];
    expect(expectAegisError(() => validateDataset(input), "UNKNOWN_COMPONENT").entity).toBe("Telemetry");
  });

  it("rejects a non-object dataset and non-array collections", () => {
    expect(expectAegisError(() => validateDataset(null), "INVALID_RECORD").entity).toBe("Dataset");

    const input = base();
    (input as { dependencies: unknown }).dependencies = "not-an-array";
    expect(expectAegisError(() => validateDataset(input), "INVALID_RECORD").field).toBe("dependencies");
  });

  it("normalizes blank optional fields to null", () => {
    const input = base();
    (input as { components: unknown[] }).components = [
      rawComponent("S001", { version: "", owner: "   " }),
      rawComponent("S002"),
    ];
    (input as { dependencies: unknown[] }).dependencies = [
      rawDependency("L001", "S002", "S001", { contract_type: "  ", strength: "", evidence: undefined }),
    ];
    const result = validateDataset(input);
    expect(result.components[0]?.version).toBeNull();
    expect(result.components[0]?.owner).toBeNull();
    expect(result.dependencies[0]?.contract_type).toBeNull();
    expect(result.dependencies[0]?.strength).toBeNull();
    expect(result.dependencies[0]?.evidence).toBeNull();
  });

  it("preserves supplied rule descriptions and order", () => {
    const result = validateDataset(base());
    expect(result.rules.map((rule) => rule.rule)).toEqual(["R1", "R2", "R3", "R4", "R5", "R6"]);
    expect(result.rules[0]?.description).toBe("Fixture description for R1");
  });

  it("reports entity/field context on errors", () => {
    const input = base();
    (input as { dependencies: unknown[] }).dependencies = [rawDependency("L001", "S002", "S001", { evidence: "" })];
    try {
      validateDataset(input);
    } catch (error) {
      expect(error).toBeInstanceOf(AegisError);
      expect((error as AegisError).entity).toBe("Dependency");
      expect((error as AegisError).recordId).toBe("L001");
    }
  });
});
