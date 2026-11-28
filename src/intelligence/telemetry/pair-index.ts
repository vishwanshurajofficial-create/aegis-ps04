import type { Dependency, TelemetryObservation } from "../../domain/types.js";
import { compareText } from "./statistics.js";

export interface DeclaredPair {
  readonly consumerId: string;
  readonly providerId: string;
  readonly dependencies: readonly Dependency[];
}

export interface ObservedPair {
  readonly consumerId: string;
  readonly providerId: string;
  readonly observations: readonly TelemetryObservation[];
}

export type PairIndex<T> = ReadonlyMap<string, ReadonlyMap<string, T>>;

function groupByPair<T extends { readonly consumer_id: string; readonly provider_id: string }>(
  records: readonly T[],
): Map<string, Map<string, T[]>> {
  const grouped = new Map<string, Map<string, T[]>>();
  for (const record of records) {
    let byProvider = grouped.get(record.consumer_id);
    if (byProvider === undefined) {
      byProvider = new Map<string, T[]>();
      grouped.set(record.consumer_id, byProvider);
    }
    const bucket = byProvider.get(record.provider_id);
    if (bucket === undefined) byProvider.set(record.provider_id, [record]);
    else bucket.push(record);
  }
  return grouped;
}

export function buildDeclaredPairIndex(dependencies: readonly Dependency[]): PairIndex<DeclaredPair> {
  const grouped = groupByPair(dependencies);
  const index = new Map<string, ReadonlyMap<string, DeclaredPair>>();
  for (const [consumerId, byProvider] of grouped) {
    const providers = new Map<string, DeclaredPair>();
    for (const [providerId, records] of byProvider) {
      providers.set(providerId, {
        consumerId,
        providerId,
        dependencies: [...records].sort((a, b) => compareText(a.edge_id, b.edge_id)),
      });
    }
    index.set(consumerId, providers);
  }
  return index;
}

export function buildObservedPairIndex(
  observations: readonly TelemetryObservation[],
): PairIndex<ObservedPair> {
  const grouped = groupByPair(observations);
  const index = new Map<string, ReadonlyMap<string, ObservedPair>>();
  for (const [consumerId, byProvider] of grouped) {
    const providers = new Map<string, ObservedPair>();
    for (const [providerId, records] of byProvider) {
      providers.set(providerId, {
        consumerId,
        providerId,
        observations: [...records].sort((a, b) => compareText(a.observation_id, b.observation_id)),
      });
    }
    index.set(consumerId, providers);
  }
  return index;
}
