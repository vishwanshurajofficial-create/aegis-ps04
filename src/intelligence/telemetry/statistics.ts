import type { Dataset } from "../../domain/types.js";
import type {
  ReconciliationScope,
  ReconciliationSummary,
  RelationshipReconciliation,
} from "./types.js";

export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function sortedCopy(values: readonly number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const ordered = sortedCopy(values);
  const lower = ordered[Math.floor((ordered.length - 1) / 2)];
  const upper = ordered[Math.floor(ordered.length / 2)];
  if (lower === undefined || upper === undefined) return null;
  return (lower + upper) / 2;
}

/** Nearest-rank percentile: sorted[ceil(p * n) - 1], with the index clamped. */
export function nearestRankPercentile(values: readonly number[], percentile: number): number | null {
  if (values.length === 0) return null;
  const ordered = sortedCopy(values);
  const rank = Math.ceil(percentile * ordered.length) - 1;
  const index = Math.min(Math.max(rank, 0), ordered.length - 1);
  return ordered[index] ?? null;
}

export function buildScope(
  dataset: Dataset,
  relationships: readonly RelationshipReconciliation[],
): ReconciliationScope {
  return {
    declaredDependencyCount: dataset.dependencies.length,
    declaredUniquePairCount: relationships.filter((relationship) => relationship.declaredEdges.length > 0).length,
    telemetryObservationCount: dataset.telemetry.length,
    observedUniquePairCount: relationships.filter((relationship) => relationship.observationCount > 0).length,
  };
}

export function buildSummary(
  relationships: readonly RelationshipReconciliation[],
): ReconciliationSummary {
  return {
    declaredAndObservedPairs: relationships.filter((relationship) => relationship.status === "DECLARED_AND_OBSERVED").length,
    declaredNotObservedInSamplePairs: relationships.filter((relationship) => relationship.status === "DECLARED_NOT_OBSERVED_IN_SAMPLE").length,
    observedNotDeclaredPairs: relationships.filter((relationship) => relationship.status === "OBSERVED_NOT_DECLARED").length,
    totalReconciledPairs: relationships.length,
  };
}
