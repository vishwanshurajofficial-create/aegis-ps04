import type { ChangeImpactResult, Dependency } from "../../domain/types.js";
import type { ScenarioOperation } from "../uncertainty/types.js";
import type {
  ChangeProof,
  ProofAffectedEvidence,
  ProofTelemetryEvidence,
  ProofUncertaintyEvidence,
} from "./types.js";

function cell(value: string): string {
  return value.replaceAll(/\r?\n/g, " ").replaceAll("|", "\\|");
}

function value(value: string | null): string {
  return value === null ? "unknown" : value;
}

function path(componentIds: readonly string[]): string {
  return componentIds.join(" -> ");
}

function riskCounts(result: ChangeImpactResult): { readonly high: number; readonly degraded: number; readonly uncertain: number } {
  const impacts = result.impacts.filter((impact) => impact.componentId !== result.root.componentId);
  return {
    high: impacts.filter((impact) => impact.risk === "High").length,
    degraded: impacts.filter((impact) => impact.risk === "Degraded").length,
    uncertain: impacts.filter((impact) => impact.risk === "Uncertain").length,
  };
}

function operationText(operation: ScenarioOperation): string {
  if (operation.type === "EXCLUDE_DEPENDENCY") return "exclude the whole relationship";
  const values: string[] = [];
  if (operation.overrides.strength !== undefined) values.push("strength=" + String(operation.overrides.strength));
  if (operation.overrides.evidence !== undefined) values.push("evidence=" + String(operation.overrides.evidence));
  if (operation.overrides.contractType !== undefined) values.push("contractType=" + String(operation.overrides.contractType));
  return values.join(", ");
}

function telemetryText(telemetry: ProofTelemetryEvidence): string {
  if (!telemetry.found) return "no declared or observed pair";
  return (telemetry.status ?? "unknown") + " / " + telemetry.observationCount + " observation(s)";
}

function appendImpactTable(lines: string[], result: ChangeImpactResult): void {
  lines.push("", "| Component | Risk | Hops | Selected component path |", "| --- | --- | ---: | --- |");
  const impacts = result.impacts.filter((impact) => impact.componentId !== result.root.componentId);
  for (const impact of impacts) {
    lines.push("| " + impact.componentId + " | " + impact.risk + " | " + impact.hopCount + " | " + cell(path(impact.componentIds)) + " |");
  }
  if (impacts.length === 0) lines.push("| none | - | 0 | - |");
}

function appendDependencyEvidence(lines: string[], affected: readonly ProofAffectedEvidence[]): void {
  if (affected.length === 0) {
    lines.push("", "No affected components.");
    return;
  }
  for (const item of affected) {
    lines.push("", "#### " + item.componentId + " — " + item.risk + ", " + item.hopCount + " hop(s)", "");
    lines.push("Path: `" + path(item.componentIds) + "`", "");
    lines.push("| Edge | Direction | Contract | Strength | Evidence | Telemetry |", "| --- | --- | --- | --- | --- | --- |");
    for (let index = 0; index < item.dependencies.length; index += 1) {
      const dependency = item.dependencies[index] as Dependency;
      const telemetry = item.telemetry[index];
      lines.push("| " + dependency.edge_id + " | " + dependency.provider_id + " -> " + dependency.consumer_id + " | " + value(dependency.contract_type) + " | " + value(dependency.strength) + " | " + value(dependency.evidence) + " | " + (telemetry === undefined ? "missing" : cell(telemetryText(telemetry))) + " |");
    }
  }
}

function appendDelta(lines: string[], proof: ChangeProof): void {
  if (proof.delta === null) {
    lines.push("", "Baseline proof only; no counterfactual delta exists.");
    return;
  }
  const before = riskCounts(proof.baseline);
  const after = proof.counterfactual === null ? before : riskCounts(proof.counterfactual);
  lines.push("", "| Metric | Baseline | Hypothetical |", "| --- | ---: | ---: |");
  lines.push("| Affected components | " + proof.delta.before.totalAffected + " | " + proof.delta.after.totalAffected + " |");
  lines.push("| High | " + before.high + " | " + after.high + " |");
  lines.push("| Degraded | " + before.degraded + " | " + after.degraded + " |");
  lines.push("| Uncertain | " + before.uncertain + " | " + after.uncertain + " |");
  lines.push("| Added | - | " + proof.delta.added.length + " |");
  lines.push("| Removed | " + proof.delta.removed.length + " | - |");
  lines.push("| Risk changes | - | " + proof.delta.riskChanges.length + " |");
  lines.push("| Path changes | - | " + proof.delta.pathChanges.length + " |");

  if (proof.delta.added.length > 0) {
    lines.push("", "### Newly affected components", "", "| Component | Risk | Hops | Path |", "| --- | --- | ---: | --- |");
    for (const added of proof.delta.added) {
      lines.push("| " + added.componentId + " | " + added.risk + " | " + added.hopCount + " | " + cell(path(added.componentIds)) + " |");
    }
  }
  if (proof.delta.removed.length > 0) {
    lines.push("", "### Removed components", "", "| Component | Previous risk | Previous hops | Previous path |", "| --- | --- | ---: | --- |");
    for (const removed of proof.delta.removed) {
      lines.push("| " + removed.componentId + " | " + removed.risk + " | " + removed.hopCount + " | " + cell(path(removed.componentIds)) + " |");
    }
  }
  if (proof.delta.riskChanges.length > 0) {
    lines.push("", "### Risk transitions", "", "| Component | Before | After |", "| --- | --- | --- |");
    for (const change of proof.delta.riskChanges) {
      lines.push("| " + change.componentId + " | " + change.beforeRisk + " | " + change.afterRisk + " |");
    }
  }
  if (proof.delta.pathChanges.length > 0) {
    lines.push("", "### Path transitions", "", "| Component | Before | After |", "| --- | --- | --- |");
    for (const change of proof.delta.pathChanges) {
      lines.push("| " + change.componentId + " | " + cell(path(change.beforeComponentIds)) + " (" + change.beforeEdgeIds.length + " hops) | " + cell(path(change.afterComponentIds)) + " (" + change.afterEdgeIds.length + " hops) |");
    }
  }
}

function appendUncertainty(lines: string[], entries: readonly ProofUncertaintyEvidence[]): void {
  if (entries.length === 0) {
    lines.push("", "No R4-uncertain dependencies.");
    return;
  }
  lines.push("", "| Edge | Direction | Reasons | Relevant | Outcome | Telemetry |", "| --- | --- | --- | --- | --- | --- |");
  for (const entry of entries) {
    lines.push("| " + entry.edgeId + " | " + entry.providerId + " -> " + entry.consumerId + " | " + cell(entry.uncertaintyReasons.join(", ")) + " | " + (entry.relevant ? "yes" : "no") + " | " + entry.outcome + " | " + cell(telemetryText(entry.telemetry)) + " |");
  }
}

export function renderChangeProofMarkdown(proof: ChangeProof): string {
  const high = riskCounts(proof.counterfactual ?? proof.baseline);
  const lines = [
    "# AEGIS Change Proof — " + proof.change.change_id + " (" + proof.proofType + ")",
    "",
    proof.proofType === "BASELINE"
      ? "Deterministic baseline engineering assessment. This is not an outage prediction."
      : "Deterministic hypothetical engineering assessment. Scenario assumptions are not source records.",
    "",
    "## 1. Executive summary",
    "",
    "- Change: `" + proof.change.change_id + "` on `" + proof.change.component_id + "` (" + proof.change.change_type + ", " + proof.change.urgency + ")",
    "- Proof type: `" + proof.proofType + "`",
    "- Baseline affected components: " + (proof.delta === null ? proof.baseline.impacts.filter((impact) => impact.componentId !== proof.baseline.root.componentId).length : proof.delta.before.totalAffected),
    "- Assessed High / Degraded / Uncertain: " + high.high + " / " + high.degraded + " / " + high.uncertain,
    "- Recommendations: " + proof.recommendations.length,
    "- R4-uncertain dependencies: " + proof.evidence.uncertainty.totalUncertain + " total, " + proof.evidence.uncertainty.relevantCount + " relevant",
    "",
    "## 2. Change definition",
    "",
    "| Field | Value |",
    "| --- | --- |",
    "| Change ID | " + proof.change.change_id + " |",
    "| Component | " + proof.change.component_id + " |",
    "| Type | " + proof.change.change_type + " |",
    "| Urgency | " + proof.change.urgency + " |",
    "| Description | " + cell(proof.change.description) + " |",
    "",
    "## 3. Baseline results",
    "",
    "Baseline affected components: " + proof.baseline.impacts.length,
  ];
  appendImpactTable(lines, proof.baseline);
  lines.push("", "## 4. Hypothetical assumptions", "");
  if (proof.assumptions.length === 0) {
    lines.push("No assumptions. This is a baseline proof.");
  } else {
    lines.push("| Type | Edge | Overrides | Reason |", "| --- | --- | --- | --- |");
    for (const operation of proof.assumptions) {
      lines.push("| " + operation.type + " | " + operation.edgeId + " | " + cell(operationText(operation)) + " | " + cell(operation.assumptionReason) + " |");
    }
  }
  lines.push("", "## 5. Counterfactual results", "");
  if (proof.counterfactual === null) {
    lines.push("No counterfactual result. This is a baseline proof.");
  } else {
    lines.push("Counterfactual affected components: " + proof.counterfactual.impacts.length);
    appendImpactTable(lines, proof.counterfactual);
  }
  lines.push("", "## 6. Impact differences");
  appendDelta(lines, proof);
  lines.push("", "## 7. Dependency evidence");
  lines.push("", "### Baseline dependency evidence");
  appendDependencyEvidence(lines, proof.evidence.baselineAffected);
  if (proof.evidence.counterfactualAffected !== null) {
    lines.push("", "### Hypothetical dependency evidence");
    appendDependencyEvidence(lines, proof.evidence.counterfactualAffected);
  }
  lines.push("", "## 8. Telemetry context");
  lines.push("", "### R4-uncertain dependencies");
  appendUncertainty(lines, proof.evidence.uncertainty.entries);
  lines.push("", "### Declared but not observed in this sample", "");
  if (proof.evidence.telemetry.declaredNotObserved.length === 0) lines.push("None.");
  for (const pair of proof.evidence.telemetry.declaredNotObserved) {
    lines.push("- " + pair.consumerId + " -> " + pair.providerId + ": " + pair.edgeIds.join(", ") + " (" + pair.observationCount + " observations)");
  }
  lines.push("", "### Observed but not declared", "");
  if (proof.evidence.telemetry.observedNotDeclared.length === 0) lines.push("None.");
  for (const pair of proof.evidence.telemetry.observedNotDeclared) {
    lines.push("- " + pair.consumerId + " -> " + pair.providerId + ": " + pair.observationCount + " observations");
  }
  lines.push("", "## 9. Recommendations", "");
  if (proof.recommendations.length === 0) {
    lines.push("No rule-based recommendations.");
  } else {
    lines.push("| ID | Category | Priority | Rationale | Components | Edges | Evidence |", "| --- | --- | --- | --- | --- | --- | --- |");
    for (const recommendation of proof.recommendations) {
      lines.push("| " + recommendation.recommendationId + " | " + recommendation.category + " | " + recommendation.priority + " | " + cell(recommendation.rationale) + " | " + recommendation.componentIds.join(", ") + " | " + recommendation.edgeIds.join(", ") + " | " + recommendation.evidenceIds.join(", ") + " |");
    }
  }
  lines.push("", "## 10. Limitations", "");
  for (const limitation of proof.limitations) lines.push("- " + limitation);
  lines.push("", "## 11. Reproducibility fingerprints", "", "| Artifact | SHA-256 |", "| --- | --- |");
  lines.push("| Dataset | `" + proof.provenance.datasetFingerprint + "` |");
  lines.push("| Rules | `" + proof.provenance.rulesFingerprint + "` |");
  lines.push("| Scenario | " + (proof.provenance.scenarioFingerprint === null ? "null" : "`" + proof.provenance.scenarioFingerprint + "`") + " |");
  lines.push("| Analysis | `" + proof.provenance.analysisFingerprint + "` |");
  lines.push("", "Fingerprint hashes support artifact integrity and reproducibility. They are not an external cryptographic attestation and do not prove that the underlying data is correct.");
  lines.push("", "## 12. Simulation disclaimer", "");
  lines.push("- Simulated risk exposure: yes");
  lines.push("- Real outage prediction: no");
  lines.push("- Scenario assumptions are facts: no");
  lines.push("- Automatic deployment approval: no");
  lines.push("");
  return lines.join("\n").trimEnd() + "\n";
}
