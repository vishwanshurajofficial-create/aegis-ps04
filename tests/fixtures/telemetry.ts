import type { TelemetryObservation } from "../../src/index.js";

export function observation(
  observationId: string,
  consumerId: string,
  providerId: string,
  overrides: Partial<TelemetryObservation> = {},
): TelemetryObservation {
  return {
    observation_id: observationId,
    timestamp: "2026-11-28 10:00:00",
    consumer_id: consumerId,
    provider_id: providerId,
    calls: 10,
    status: "OK",
    latency_ms: 20,
    ...overrides,
  };
}
