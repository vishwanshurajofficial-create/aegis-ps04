import type { TelemetryObservation, TelemetryStatus } from "../../domain/types.js";
import { compareText, median, nearestRankPercentile, sum } from "./statistics.js";
import type {
  LatencyStatistics,
  ReportedCallsByStatus,
  StatusObservationCounts,
  TelemetryAggregate,
} from "./types.js";

function zeroStatusCounts(): StatusObservationCounts {
  return { OK: 0, Retry: 0, Timeout: 0 };
}

function zeroCallCounts(): ReportedCallsByStatus {
  return { OK: 0, Retry: 0, Timeout: 0 };
}

function emptyLatency(): LatencyStatistics {
  return { min: null, max: null, mean: null, median: null, p95: null };
}

export function emptyTelemetryAggregate(): TelemetryAggregate {
  return {
    observationCount: 0,
    observationIds: [],
    totalReportedCalls: 0,
    statusObservationCounts: zeroStatusCounts(),
    reportedCallsByStatus: zeroCallCounts(),
    latencyMs: emptyLatency(),
    firstObservedAt: null,
    lastObservedAt: null,
  };
}

/** Sorts by observation ID so the aggregate is independent of input order. */
export function aggregateObservations(
  observations: readonly TelemetryObservation[],
): TelemetryAggregate {
  if (observations.length === 0) return emptyTelemetryAggregate();

  const ordered = [...observations].sort((a, b) => compareText(a.observation_id, b.observation_id));
  const statusObservationCounts: Record<TelemetryStatus, number> = zeroStatusCounts();
  const reportedCallsByStatus: Record<TelemetryStatus, number> = zeroCallCounts();
  let totalReportedCalls = 0;
  const latencies: number[] = [];

  for (const observation of ordered) {
    totalReportedCalls += observation.calls;
    statusObservationCounts[observation.status] += 1;
    reportedCallsByStatus[observation.status] += observation.calls;
    latencies.push(observation.latency_ms);
  }

  const latencyTotal = sum(latencies);
  const timestamps = ordered.map((observation) => observation.timestamp).sort(compareText);
  const firstObservedAt = timestamps[0] ?? null;
  const lastObservedAt = timestamps[timestamps.length - 1] ?? null;

  return {
    observationCount: ordered.length,
    observationIds: ordered.map((observation) => observation.observation_id),
    totalReportedCalls,
    statusObservationCounts,
    reportedCallsByStatus,
    latencyMs: {
      min: Math.min(...latencies),
      max: Math.max(...latencies),
      mean: latencyTotal / ordered.length,
      median: median(latencies),
      p95: nearestRankPercentile(latencies, 0.95),
    },
    firstObservedAt,
    lastObservedAt,
  };
}
