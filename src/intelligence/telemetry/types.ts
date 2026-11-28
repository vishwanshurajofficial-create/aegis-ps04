import type { Dependency, TelemetryObservation } from "../../domain/types.js";

export type ReconciliationStatus =
  | "DECLARED_AND_OBSERVED"
  | "DECLARED_NOT_OBSERVED_IN_SAMPLE"
  | "OBSERVED_NOT_DECLARED";

export interface StatusObservationCounts {
  readonly OK: number;
  readonly Retry: number;
  readonly Timeout: number;
}

export interface ReportedCallsByStatus {
  readonly OK: number;
  readonly Retry: number;
  readonly Timeout: number;
}

export interface LatencyStatistics {
  readonly min: number | null;
  readonly max: number | null;
  readonly mean: number | null;
  readonly median: number | null;
  readonly p95: number | null;
}

/** Statistics over observations, never over individual requests. */
export interface TelemetryAggregate {
  readonly observationCount: number;
  readonly observationIds: readonly string[];
  readonly totalReportedCalls: number;
  readonly statusObservationCounts: StatusObservationCounts;
  readonly reportedCallsByStatus: ReportedCallsByStatus;
  readonly latencyMs: LatencyStatistics;
  readonly firstObservedAt: string | null;
  readonly lastObservedAt: string | null;
}

export interface RelationshipReconciliation extends TelemetryAggregate {
  readonly consumerId: string;
  readonly providerId: string;
  readonly status: ReconciliationStatus;
  readonly declaredEdges: readonly Dependency[];
}

export interface ReconciliationScope {
  readonly declaredDependencyCount: number;
  readonly declaredUniquePairCount: number;
  readonly telemetryObservationCount: number;
  readonly observedUniquePairCount: number;
}

export interface ReconciliationSummary {
  readonly declaredAndObservedPairs: number;
  readonly declaredNotObservedInSamplePairs: number;
  readonly observedNotDeclaredPairs: number;
  readonly totalReconciledPairs: number;
}

export interface ReconciliationDisclaimers {
  readonly telemetryProvesDependency: false;
  readonly absenceOfObservationProvesAbsence: false;
  readonly observedUndeclaredCreatesOfficialEdge: false;
  readonly absenceOfObservedOnlyProvesCompleteness: false;
  readonly realOutagePrediction: false;
}

export interface TelemetryReconciliationReport {
  readonly schemaVersion: string;
  readonly scope: ReconciliationScope;
  readonly summary: ReconciliationSummary;
  readonly relationships: readonly RelationshipReconciliation[];
  readonly disclaimers: ReconciliationDisclaimers;
}

export interface TelemetryRelationshipEvidence {
  readonly found: boolean;
  readonly consumerId: string;
  readonly providerId: string;
  readonly status: ReconciliationStatus | null;
  readonly declaredEdges: readonly Dependency[];
  readonly observations: readonly TelemetryObservation[];
}

export interface TelemetryExplorer {
  getRelationshipEvidence(consumerId: string, providerId: string): TelemetryRelationshipEvidence;
}
