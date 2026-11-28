import { describe, expect, it } from "vitest";
import {
  AegisError,
  canonicalStringify,
  createChangeProof,
  fingerprintDataset,
  fingerprintScenario,
  renderChangeProofMarkdown,
  validateDataset,
  type CounterfactualScenario,
  type Dataset,
  type Dependency,
} from "../src/index.js";
import { change } from "./fixtures/changes.js";
import { components } from "./fixtures/components.js";
import { makeDataset } from "./fixtures/dataset.js";
import { dependency } from "./fixtures/dependencies.js";
import { suppliedRules } from "./fixtures/rules.js";
import { observation } from "./fixtures/telemetry.js";

function dataset(): Dataset {
  const deps: Dependency[] = [
    dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
    dependency("L002", "S003", "S002", "API", "Unknown", "Inferred"),
    dependency("L003", "S004", "S001", "Event", "Hard", "Confirmed"),
  ];
  return makeDataset({
    components: components("S001", "S002", "S003", "S004"),
    dependencies: deps,
    changes: [change("CH001", "S001", "Event incompatible"), change("CH002", "S002", "API incompatible")],
    telemetry: [
      observation("O001", "S002", "S001"),
      observation("O002", "S003", "S002", { status: "Timeout", calls: 4, latency_ms: 90 }),
      observation("O003", "S003", "S004", { status: "Retry", calls: 2, latency_ms: 40 }),
    ],
  });
}

function scenario(operations: CounterfactualScenario["operations"]): CounterfactualScenario {
  return {
    scenarioId: "COMPOUND-001",
    title: "Proof fixture",
    description: "Fixture proof scenario",
    operations,
  };
}

describe("change proof", () => {
  it("produces a deterministic baseline proof with evidence and recommendations", () => {
    const proof = createChangeProof(dataset(), "CH001");
    expect(proof.schemaVersion).toBe("1.0");
    expect(proof.proofType).toBe("BASELINE");
    expect(proof.counterfactual).toBeNull();
    expect(proof.delta).toBeNull();
    expect(proof.assumptions).toEqual([]);
    expect(proof.provenance.datasetFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(proof.provenance.rulesFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(proof.provenance.scenarioFingerprint).toBeNull();
    expect(proof.provenance.analysisFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(proof.baseline.impacts.map((impact) => impact.componentId + ":" + impact.risk)).toEqual([
      "S002:High",
      "S003:Uncertain",
      "S004:High",
    ]);
    expect(proof.evidence.baselineAffected.map((item) => item.componentId)).toEqual(["S002", "S003", "S004"]);
    expect(proof.evidence.uncertainty.totalUncertain).toBe(1);
    expect(proof.evidence.uncertainty.relevantCount).toBe(1);
    expect(proof.evidence.uncertainty.entries[0]).toMatchObject({
      edgeId: "L002",
      relevant: true,
      outcome: "CHANGES_RISK",
      telemetry: { found: true, status: "DECLARED_AND_OBSERVED", observationCount: 1 },
    });
    expect(proof.evidence.telemetry.declaredNotObserved.map((pair) => pair.providerId + "->" + pair.consumerId)).toEqual(["S001->S004"]);
    expect(proof.evidence.telemetry.observedNotDeclared.map((pair) => pair.providerId + "->" + pair.consumerId)).toEqual(["S004->S003"]);
    expect(proof.recommendations.map((item) => item.recommendationId)).toEqual([
      "REC-CONTRACT-COMPATIBILITY",
      "REC-DEPENDENCY-CLARIFICATION",
      "REC-OBSERVATION-WINDOW",
      "REC-UNDECLARED-INTERACTION",
    ]);
    expect(proof.recommendations.every((item) => item.evidenceIds.length > 0)).toBe(true);
    expect(proof.disclaimers).toEqual({
      simulatedRiskExposure: true,
      realOutagePrediction: false,
      scenarioAssumptionsAreFacts: false,
      automaticDeploymentApproval: false,
    });
    const markdown = renderChangeProofMarkdown(proof);
    expect(markdown).toContain("## 1. Executive summary");
    expect(markdown).toContain("## 12. Simulation disclaimer");
    expect(markdown).not.toContain("Generated at");
  });

  it("keeps original dependency evidence when a scenario changes an assumption", () => {
    const proof = createChangeProof(dataset(), "CH001", {
      scenario: scenario([
        { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Promote unknown edge", overrides: { strength: "Hard", evidence: "Confirmed" } },
      ]),
    });
    expect(proof.proofType).toBe("HYPOTHETICAL");
    expect(proof.counterfactual?.impacts.map((impact) => impact.componentId + ":" + impact.risk)).toEqual([
      "S002:High",
      "S003:High",
      "S004:High",
    ]);
    expect(proof.delta?.riskChanges).toEqual([{ componentId: "S003", beforeRisk: "Uncertain", afterRisk: "High" }]);
    expect(proof.assumptions).toHaveLength(1);
    expect(proof.evidence.counterfactualAffected?.find((item) => item.componentId === "S003")?.dependencies[1]).toMatchObject({
      edge_id: "L002",
      strength: "Unknown",
      evidence: "Inferred",
    });
    expect(proof.recommendations.some((item) => item.recommendationId === "REC-CONTRACT-COMPATIBILITY")).toBe(true);
    const markdown = renderChangeProofMarkdown(proof);
    expect(markdown).toContain("### Risk transitions");
    expect(markdown).toContain("| S003 | Uncertain | High |");
  });

  it("records contract removal as an assumption, not as a source record", () => {
    const proof = createChangeProof(dataset(), "CH001", {
      scenario: scenario([
        { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Contract unknown", overrides: { contractType: null } },
      ]),
    });
    const assumption = proof.assumptions[0];
    expect(assumption?.type).toBe("OVERRIDE_DEPENDENCY");
    if (assumption?.type !== "OVERRIDE_DEPENDENCY") throw new Error("expected override assumption");
    expect(assumption.overrides.contractType).toBeNull();
    expect(proof.recommendations.some((item) => item.recommendationId === "REC-CONTRACT-RECLASSIFICATION")).toBe(true);
    expect(proof.evidence.baselineAffected.flatMap((item) => item.dependencies).find((item) => item.edge_id === "L002")?.contract_type).toBe("API");
  });

  it("is stable under dataset and operation array permutations", () => {
    const base = dataset();
    const permuted = validateDataset({
      components: [...base.components].reverse(),
      dependencies: [...base.dependencies].reverse(),
      changes: [...base.changes].reverse(),
      rules: [...suppliedRules()].reverse(),
      telemetry: [...base.telemetry].reverse(),
    });
    const operations: CounterfactualScenario["operations"] = [
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "Promote", overrides: { strength: "Hard", evidence: "Confirmed" } },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "Soften", overrides: { strength: "Soft" } },
    ];
    const first = createChangeProof(base, "CH001", { scenario: scenario(operations) });
    const second = createChangeProof(permuted, "CH001", { scenario: scenario([...operations].reverse()) });
    expect(fingerprintDataset(permuted)).toBe(fingerprintDataset(base));
    expect(fingerprintScenario(scenario([...operations].reverse()))).toBe(fingerprintScenario(scenario(operations)));
    expect(second.provenance).toEqual(first.provenance);
    expect(second).toEqual(first);
  });

  it("rejects unknown changes and invalid scenarios before writing a proof", () => {
    expect(() => createChangeProof(dataset(), "CH999")).toThrowError(AegisError);
    expect(() => createChangeProof(dataset(), "CH001", {
      scenario: scenario([{ type: "EXCLUDE_DEPENDENCY", edgeId: "L999", assumptionReason: "Missing" }]),
    })).toThrowError();
  });

  it("renders added, removed, and contract-assumption evidence", () => {
    const base = makeDataset({
      components: components("S001", "S002", "S003", "S004", "S005"),
      dependencies: [
        dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "Event", "Hard", "Confirmed"),
        dependency("L003", "S004", "S001", "Event", "Hard", "Confirmed"),
        dependency("L004", "S005", "S001", "API", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "Event incompatible")],
    });
    const proof = createChangeProof(base, "CH001", {
      scenario: scenario([
        { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "Contract removed", overrides: { contractType: null } },
        { type: "OVERRIDE_DEPENDENCY", edgeId: "L004", assumptionReason: "Contract added", overrides: { contractType: "Event" } },
      ]),
    });
    expect(proof.delta?.added.map((item) => item.componentId)).toEqual(["S005"]);
    expect(proof.delta?.removed.map((item) => item.componentId)).toEqual(["S002", "S003"]);
    expect(proof.recommendations.map((item) => item.recommendationId)).toContain("REC-CONTRACT-RECLASSIFICATION");
    const markdown = renderChangeProofMarkdown(proof);
    expect(markdown).toContain("### Newly affected components");
    expect(markdown).toContain("### Removed components");
    expect(markdown).toContain("contractType=null");
    expect(markdown).toContain("### Hypothetical dependency evidence");
  });

  it("renders a path-only transition and an exclusion recommendation", () => {
    const base = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
        dependency("L002", "S003", "S002", "API", "Hard", "Confirmed"),
        dependency("L004", "S003", "S001", "Event", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "Event incompatible")],
    });
    const proof = createChangeProof(base, "CH001", {
      scenario: scenario([
        { type: "EXCLUDE_DEPENDENCY", edgeId: "L004", assumptionReason: "Direct path absent" },
      ]),
    });
    expect(proof.delta?.pathChanges.map((item) => item.componentId)).toEqual(["S003"]);
    expect(proof.delta?.riskChanges).toEqual([]);
    expect(proof.delta?.added).toEqual([]);
    expect(proof.delta?.removed).toEqual([]);
    expect(proof.recommendations.map((item) => item.recommendationId)).toContain("REC-DEPENDENCY-EXCLUSION");
    const markdown = renderChangeProofMarkdown(proof);
    expect(markdown).toContain("### Path transitions");
    expect(markdown).toContain("exclude the whole relationship");
  });

  it("renders empty affected, uncertainty, telemetry, and recommendation sections", () => {
    const base = makeDataset({
      components: components("S001"),
      changes: [change("CH001", "S001", "Event incompatible")],
    });
    const proof = createChangeProof(base, "CH001");
    expect(proof.recommendations).toEqual([]);
    expect(proof.evidence.baselineAffected).toEqual([]);
    const markdown = renderChangeProofMarkdown(proof);
    expect(markdown).toContain("| none | - | 0 | - |");
    expect(markdown).toContain("No affected components.");
    expect(markdown).toContain("No R4-uncertain dependencies.");
    expect(markdown).toContain("None.");
    expect(markdown).toContain("No rule-based recommendations.");
  });

  it("sorts multiple declared/observed telemetry gaps deterministically", () => {
    const base = makeDataset({
      components: components("S001", "S002", "S003"),
      dependencies: [
        dependency("L001", "S002", "S001", "Event", "Hard", "Confirmed"),
        dependency("L002", "S003", "S001", "API", "Hard", "Confirmed"),
      ],
      changes: [change("CH001", "S001", "Event incompatible")],
      telemetry: [
        observation("O001", "S002", "S003"),
        observation("O002", "S003", "S002"),
      ],
    });
    const proof = createChangeProof(base, "CH001");
    expect(proof.evidence.telemetry.declaredNotObserved.map((pair) => pair.consumerId + "<-" + pair.providerId)).toEqual([
      "S002<-S001",
      "S003<-S001",
    ]);
    expect(proof.evidence.telemetry.observedNotDeclared.map((pair) => pair.consumerId + "<-" + pair.providerId)).toEqual([
      "S002<-S003",
      "S003<-S002",
    ]);
    expect(canonicalStringify({ b: 1, a: undefined, c: [2, { z: null }] })).toBe('{"b":1,"c":[2,{"z":null}]}');
  });

});
