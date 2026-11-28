import type { Dataset } from "../../domain/types.js";
import { aggregateObservations } from "./aggregate-observations.js";
import { buildScope, buildSummary, compareText } from "./statistics.js";
import type {
  ReconciliationDisclaimers,
  ReconciliationScope,
  ReconciliationStatus,
  ReconciliationSummary,
  RelationshipReconciliation,
  TelemetryReconciliationReport,
} from "./types.js";

export const TELEMETRY_SCHEMA_VERSION = "1.0";

const DISCLAIMERS: ReconciliationDisclaimers = {
  telemetryProvesDependency: false,
  absenceOfObservationProvesAbsence: false,
  observedUndeclaredCreatesOfficialEdge: false,
  absenceOfObservedOnlyProvesCompleteness: false,
  realOutagePrediction: false,
};

function sortRelationships(
  relationships: readonly RelationshipReconciliation[],
): RelationshipReconciliation[] {
  return [...relationships].sort((a, b) =>
    compareText(a.consumerId, b.consumerId)
    || compareText(a.providerId, b.providerId)
    || compareText(a.status, b.status),
  );
}

function expectedStatus(declared: boolean, observed: boolean): ReconciliationStatus {
  if (declared && observed) return "DECLARED_AND_OBSERVED";
  if (declared) return "DECLARED_NOT_OBSERVED_IN_SAMPLE";
  return "OBSERVED_NOT_DECLARED";
}

function assertRelationships(
  dataset: Dataset,
  relationships: readonly RelationshipReconciliation[],
): void {
  const seen = new Map<string, Set<string>>();
  const sourceEdgeIds = new Set(dataset.dependencies.map((edge) => edge.edge_id));
  const sourceObservationIds = new Set(dataset.telemetry.map((observation) => observation.observation_id));
  const declaredEdgeIds = new Set<string>();
  const observationIds = new Set<string>();
  let declaredEdges = 0;
  let observations = 0;

  for (const relationship of relationships) {
    let providers = seen.get(relationship.consumerId);
    if (providers === undefined) {
      providers = new Set<string>();
      seen.set(relationship.consumerId, providers);
    }
    if (providers.has(relationship.providerId)) {
      throw new Error("Telemetry reconciliation invariant failed: duplicate pair");
    }
    providers.add(relationship.providerId);

    const declared = relationship.declaredEdges.length > 0;
    const observed = relationship.observationCount > 0;
    if (!declared && !observed) {
      throw new Error("Telemetry reconciliation invariant failed: empty pair");
    }
    if (relationship.status !== expectedStatus(declared, observed)) {
      throw new Error("Telemetry reconciliation invariant failed: pair status");
    }
    if (relationship.observationCount !== relationship.observationIds.length) {
      throw new Error("Telemetry reconciliation invariant failed: observation ID count");
    }
    if (relationship.statusObservationCounts.OK
      + relationship.statusObservationCounts.Retry
      + relationship.statusObservationCounts.Timeout !== relationship.observationCount) {
      throw new Error("Telemetry reconciliation invariant failed: status count total");
    }
    if (relationship.reportedCallsByStatus.OK
      + relationship.reportedCallsByStatus.Retry
      + relationship.reportedCallsByStatus.Timeout !== relationship.totalReportedCalls) {
      throw new Error("Telemetry reconciliation invariant failed: reported call total");
    }

    for (const edge of relationship.declaredEdges) {
      if (edge.consumer_id !== relationship.consumerId || edge.provider_id !== relationship.providerId) {
        throw new Error("Telemetry reconciliation invariant failed: declared edge pair");
      }
      if (!sourceEdgeIds.has(edge.edge_id) || declaredEdgeIds.has(edge.edge_id)) {
        throw new Error("Telemetry reconciliation invariant failed: declared edge identity");
      }
      declaredEdgeIds.add(edge.edge_id);
    }

    for (const observationId of relationship.observationIds) {
      if (!sourceObservationIds.has(observationId) || observationIds.has(observationId)) {
        throw new Error("Telemetry reconciliation invariant failed: observation identity");
      }
      observationIds.add(observationId);
    }
    declaredEdges += relationship.declaredEdges.length;
    observations += relationship.observationCount;
  }

  if (declaredEdges !== dataset.dependencies.length || declaredEdgeIds.size !== sourceEdgeIds.size) {
    throw new Error("Telemetry reconciliation invariant failed: declared edge count");
  }
  if (observations !== dataset.telemetry.length || observationIds.size !== sourceObservationIds.size) {
    throw new Error("Telemetry reconciliation invariant failed: observation count");
  }
}

export function buildTelemetryReconciliationReport(
  dataset: Dataset,
  relationships: readonly RelationshipReconciliation[],
): TelemetryReconciliationReport {
  assertRelationships(dataset, relationships);
  const ordered = sortRelationships(relationships);
  const scope: ReconciliationScope = buildScope(dataset, ordered);
  const summary: ReconciliationSummary = buildSummary(ordered);

  if (summary.totalReconciledPairs !== ordered.length
    || summary.declaredAndObservedPairs + summary.declaredNotObservedInSamplePairs + summary.observedNotDeclaredPairs !== ordered.length) {
    throw new Error("Telemetry reconciliation invariant failed: summary counts");
  }

  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    scope,
    summary,
    relationships: ordered,
    disclaimers: { ...DISCLAIMERS },
  };
}

function markdownCell(value: string): string {
  return value.replaceAll("|", "\\|");
}

function formatMetric(value: number | null): string {
  return value === null ? "n/a" : String(Math.round(value * 1000) / 1000);
}

function statusTable(relationships: readonly RelationshipReconciliation[]): string[] {
  const observations = relationships.reduce((total, relationship) => total + relationship.observationCount, 0);
  const ok = relationships.reduce((total, relationship) => total + relationship.statusObservationCounts.OK, 0);
  const retry = relationships.reduce((total, relationship) => total + relationship.statusObservationCounts.Retry, 0);
  const timeout = relationships.reduce((total, relationship) => total + relationship.statusObservationCounts.Timeout, 0);
  const callsOk = relationships.reduce((total, relationship) => total + relationship.reportedCallsByStatus.OK, 0);
  const callsRetry = relationships.reduce((total, relationship) => total + relationship.reportedCallsByStatus.Retry, 0);
  const callsTimeout = relationships.reduce((total, relationship) => total + relationship.reportedCallsByStatus.Timeout, 0);
  return [
    "| Status | Observations | Reported calls grouped by observation status |",
    "| --- | ---: | ---: |",
    "| OK | " + ok + " | " + callsOk + " |",
    "| Retry | " + retry + " | " + callsRetry + " |",
    "| Timeout | " + timeout + " | " + callsTimeout + " |",
    "| Total | " + observations + " | " + (callsOk + callsRetry + callsTimeout) + " |",
  ];
}

export function renderTelemetryMarkdown(
  report: TelemetryReconciliationReport,
  dataset: Dataset,
): string {
  const global = aggregateObservations(dataset.telemetry);
  const observedRelationships = report.relationships
    .filter((relationship) => relationship.observationCount > 0)
    .sort((a, b) =>
      b.totalReportedCalls - a.totalReportedCalls
      || b.observationCount - a.observationCount
      || compareText(a.consumerId, b.consumerId)
      || compareText(a.providerId, b.providerId),
    )
    .slice(0, 10);
  const candidates = report.relationships.filter((relationship) => relationship.status === "OBSERVED_NOT_DECLARED");
  const lines: string[] = [
    "# AEGIS Telemetry Reconciliation",
    "",
    "Evidence-based reconciliation of the supplied synthetic dependency and telemetry records.",
    "",
    "## Scope",
    "",
    "| Metric | Value |",
    "| --- | ---: |",
    "| Declared dependency records | " + report.scope.declaredDependencyCount + " |",
    "| Declared unique directed pairs | " + report.scope.declaredUniquePairCount + " |",
    "| Telemetry observations | " + report.scope.telemetryObservationCount + " |",
    "| Observed unique directed pairs | " + report.scope.observedUniquePairCount + " |",
    "| Reconciled directed pairs | " + report.summary.totalReconciledPairs + " |",
    "",
    "## Classification counts",
    "",
    "| Classification | Pairs |",
    "| --- | ---: |",
    "| DECLARED_AND_OBSERVED | " + report.summary.declaredAndObservedPairs + " |",
    "| DECLARED_NOT_OBSERVED_IN_SAMPLE | " + report.summary.declaredNotObservedInSamplePairs + " |",
    "| OBSERVED_NOT_DECLARED | " + report.summary.observedNotDeclaredPairs + " |",
    "",
    "## Largest observed interaction groups",
    "",
  ];

  if (observedRelationships.length === 0) {
    lines.push("No observed interactions in the supplied sample.");
  } else {
    lines.push("| Consumer | Provider | Classification | Observations | Reported calls | p95 latency (ms) |");
    lines.push("| --- | --- | --- | ---: | ---: | ---: |");
    for (const relationship of observedRelationships) {
      lines.push(
        "| " + markdownCell(relationship.consumerId)
        + " | " + markdownCell(relationship.providerId)
        + " | " + relationship.status
        + " | " + relationship.observationCount
        + " | " + relationship.totalReportedCalls
        + " | " + formatMetric(relationship.latencyMs.p95)
        + " |",
      );
    }
  }

  lines.push("", "## Status distribution", "");
  lines.push(...statusTable(report.relationships));
  lines.push("", "Status counts describe observations, not proven individual request outcomes.", "");
  lines.push("## Latency summary", "");
  lines.push("| Metric | Milliseconds |");
  lines.push("| --- | ---: |");
  lines.push("| Minimum | " + formatMetric(global.latencyMs.min) + " |");
  lines.push("| Maximum | " + formatMetric(global.latencyMs.max) + " |");
  lines.push("| Mean | " + formatMetric(global.latencyMs.mean) + " |");
  lines.push("| Median | " + formatMetric(global.latencyMs.median) + " |");
  lines.push("| p95 (nearest-rank) | " + formatMetric(global.latencyMs.p95) + " |");
  lines.push("", "These statistics describe observations, not necessarily individual calls.", "");
  lines.push("## Candidate relationships requiring investigation", "");

  if (candidates.length === 0) {
    lines.push("No OBSERVED_NOT_DECLARED pairs were found in this sample. This does not prove the declared graph is complete.");
  } else {
    lines.push("These pairs are candidates only. They are not confirmed contractual dependencies and are not official graph edges.");
    lines.push("");
    lines.push("| Consumer | Provider | Observations | Reported calls |");
    lines.push("| --- | --- | ---: | ---: |");
    for (const relationship of candidates) {
      lines.push(
        "| " + markdownCell(relationship.consumerId)
        + " | " + markdownCell(relationship.providerId)
        + " | " + relationship.observationCount
        + " | " + relationship.totalReportedCalls
        + " |",
      );
    }
  }

  lines.push(
    "",
    "## Limitations",
    "",
    "- The telemetry sample is bounded and synthetic; absence from it does not prove a dependency is unused, inactive, obsolete or nonexistent.",
    "- An observed interaction is evidence, not a contractual dependency. No API, Data, Event or Auth contract is inferred.",
    "- OBSERVED_NOT_DECLARED pairs are investigation candidates and are never inserted into the official R1-R6 graph.",
    "- Status counts are observation counts. Reported calls are grouped by observation status, not individually reclassified.",
    "- Latency is summarized over observations, not over individual requests.",
    "- Timestamps remain local IST strings; first/last boundaries use the validated fixed-width format without UTC conversion.",
    "- Results are simulated risk and architecture evidence for PS-04, not real outage predictions or real-world architecture discovery.",
    "",
  );

  return lines.join("\n").trimEnd() + "\n";
}