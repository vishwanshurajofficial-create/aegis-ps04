import type { Dependency } from "../domain/types.js";

/** R1: adjacency is indexed by provider. Each edge points provider -> consumer. */
export interface DependencyGraph {
  readonly byProvider: ReadonlyMap<string, readonly Dependency[]>;
  readonly componentIds: ReadonlySet<string>;
}

export function compareEdgeIds(a: Dependency, b: Dependency): number {
  return a.edge_id < b.edge_id ? -1 : a.edge_id > b.edge_id ? 1 : 0;
}

/** Adjacency is sorted once so BFS discovery order is edge-ID lexical order. */
export function buildAdjacency(
  dependencies: readonly Dependency[],
): ReadonlyMap<string, readonly Dependency[]> {
  const byProvider = new Map<string, Dependency[]>();
  for (const dependency of dependencies) {
    const outgoing = byProvider.get(dependency.provider_id);
    if (outgoing === undefined) byProvider.set(dependency.provider_id, [dependency]);
    else outgoing.push(dependency);
  }
  for (const outgoing of byProvider.values()) outgoing.sort(compareEdgeIds);
  return byProvider;
}
