import type { CounterfactualResult, ImpactDelta, ScenarioOperation, UncertaintyFrontierEntry, UncertaintyFrontierResult } from "./types.js";

function cell(value: string): string {
  return value.replaceAll(/\r?\n/g, " ").replaceAll("|", "\\|");
}

function operationText(operation: ScenarioOperation): string {
  if (operation.type === "EXCLUDE_DEPENDENCY") return "exclude";
  const parts: string[] = [];
  if (operation.overrides.strength !== undefined) parts.push("strength=" + String(operation.overrides.strength));
  if (operation.overrides.evidence !== undefined) parts.push("evidence=" + String(operation.overrides.evidence));
  if (operation.overrides.contractType !== undefined) parts.push("contractType=" + String(operation.overrides.contractType));
  return parts.join("; ");
}

function appendDelta(lines: string[], delta: ImpactDelta): void {
  lines.push("| Metric | Before | After |", "| --- | ---: | ---: |");
  lines.push("| Affected components | " + delta.before.totalAffected + " | " + delta.after.totalAffected + " |");
  lines.push("| High | " + delta.before.high + " | " + delta.after.high + " |");
  lines.push("| Degraded | " + delta.before.degraded + " | " + delta.after.degraded + " |");
  lines.push("| Uncertain | " + delta.before.uncertain + " | " + delta.after.uncertain + " |");
  if (delta.added.length > 0) {
    lines.push("", "Added impacts:", "");
    for (const item of delta.added) lines.push("- " + item.componentId + " (" + item.risk + ", " + item.hopCount + " hops): " + item.edgeIds.join(" -> "));
  }
  if (delta.removed.length > 0) {
    lines.push("", "Removed impacts:", "");
    for (const item of delta.removed) lines.push("- " + item.componentId + " (" + item.risk + ", " + item.hopCount + " hops): " + item.edgeIds.join(" -> "));
  }
  if (delta.riskChanges.length > 0) {
    lines.push("", "Risk changes:", "");
    for (const item of delta.riskChanges) lines.push("- " + item.componentId + ": " + item.beforeRisk + " -> " + item.afterRisk);
  }
  if (delta.pathChanges.length > 0) {
    lines.push("", "Path changes:", "");
    for (const item of delta.pathChanges) lines.push("- " + item.componentId + ": " + item.beforeEdgeIds.join(" -> ") + " => " + item.afterEdgeIds.join(" -> "));
  }
}

function telemetry(entry: UncertaintyFrontierEntry): string {
  return entry.telemetry.status ?? "not found";
}

export function renderUncertaintyFrontierMarkdown(result: UncertaintyFrontierResult): string {
  const lines: string[] = [
    "# AEGIS Uncertainty Frontier",
    "",
    "Hypothetical single-edge promotion analysis. These are simulation assumptions, not dataset facts.",
    "",
    "- Change: `" + result.changeId + "`",
    "- Baseline affected components: " + result.baseline.summary.totalAffected,
    "- Uncertain dependencies: " + result.summary.uncertainDependencyCount,
    "- Structurally relevant: " + result.summary.relevantFrontierCount,
    "- Promotion changes the best result: " + result.summary.outcomeChangingCount,
    "- No change to best result: " + result.summary.noChangeToBestResultCount,
    "",
    "## Frontier",
    "",
    "| Edge | Direction | Contract | Reasons | Telemetry | Observations | Relevant | Outcome | Differences |",
    "| --- | --- | --- | --- | --- | ---: | --- | --- | ---: |",
  ];
  for (const entry of result.frontier) {
    const dependency = entry.dependency;
    lines.push("| " + dependency.edge_id + " | " + dependency.provider_id + " -> " + dependency.consumer_id + " | " + (dependency.contract_type ?? "null") + " | " + entry.uncertaintyReasons.join(", ") + " | " + telemetry(entry) + " | " + entry.telemetry.observationCount + " | " + (entry.relevant ? "yes" : "no") + " | `" + entry.outcome + "` | " + entry.differenceCount + " |");
  }
  lines.push("", "## Promotion details", "");
  const changing = result.frontier.filter((entry) => entry.relevant && entry.outcome !== "NO_CHANGE_TO_BEST_RESULT");
  if (changing.length === 0) {
    lines.push("No single-edge promotion changed the selected best result in this dataset.");
  } else {
    for (const entry of changing) {
      lines.push("### " + entry.dependency.edge_id + ": " + entry.dependency.provider_id + " -> " + entry.dependency.consumer_id, "");
      lines.push("- Outcome: `" + entry.outcome + "`", "- Assumption: " + (entry.promotion?.assumption.assumptionReason ?? "n/a"), "");
      if (entry.promotion !== null) appendDelta(lines, entry.promotion.delta);
      lines.push("");
    }
  }
  lines.push("## Limitations", "", "- The frontier is an investigation aid, not a probability ranking or failure forecast.", "- Telemetry coverage is contextual evidence and does not alter R4 or official risk.", "- A no-change result can mean a stronger alternative path already dominates the promoted edge.", "- All promotions are isolated hypothetical scenarios; the original dataset and official benchmark are unchanged.", "");
  return lines.join("\n").trimEnd() + "\n";
}

export function renderCounterfactualMarkdown(result: CounterfactualResult): string {
  const lines: string[] = [
    "# AEGIS Counterfactual Analysis",
    "",
    "Classification: `HYPOTHETICAL`. This report is a simulation, not a statement about production.",
    "",
    "- Scenario: `" + result.scenarioId + "`",
    "- Change: `" + result.changeId + "`",
    "- Baseline affected components: " + result.baseline.summary.totalAffected,
    "- Counterfactual affected components: " + result.counterfactual.summary.totalAffected,
    "- Affected set changed: " + (result.delta.affectedSetChanged ? "yes" : "no"),
    "- Any risk changed: " + (result.delta.anyRiskChanged ? "yes" : "no"),
    "- Any path changed: " + (result.delta.anyPathChanged ? "yes" : "no"),
    "",
    "## Assumptions",
    "",
    "| Type | Edge | Reason | Overrides |",
    "| --- | --- | --- | --- |",
  ];
  for (const operation of result.assumptions) {
    lines.push("| " + operation.type + " | " + operation.edgeId + " | " + cell(operation.assumptionReason) + " | " + cell(operationText(operation)) + " |");
  }
  lines.push("", "## Aggregate difference", "");
  appendDelta(lines, result.delta);
  lines.push("", "## Limitations", "", "- The scenario is hypothetical; it does not mutate the validated dataset or the official benchmark engine.", "- Overrides change only the named dependency fields; all other records and telemetry stay unchanged.", "- An excluded dependency is absent only from the overlay used for this scenario, never from the source dataset.", "- These results are simulated risk evidence, not outage predictions or production change approval.", "");
  return lines.join("\n").trimEnd() + "\n";
}
