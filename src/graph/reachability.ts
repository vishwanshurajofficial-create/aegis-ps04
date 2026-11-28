import type { Dependency } from "../domain/types.js";
import type { DependencyGraph } from "./adjacency.js";

/**
 * Expanded traversal states. The root starts in INITIAL (R2 still applies);
 * every component reached by an edge is DOWNSTREAM (R3 applies, including a
 * root reached again through a real cycle).
 */
export const TRAVERSAL_PHASES = ["INITIAL", "DOWNSTREAM"] as const;
export type TraversalPhase = (typeof TRAVERSAL_PHASES)[number];

export interface TraversalState {
  readonly componentId: string;
  readonly phase: TraversalPhase;
}

export interface TraversalNode {
  readonly state: TraversalState;
  readonly parentKey: string | null;
  readonly viaDependency: Dependency | null;
}

export interface ReachabilityResult {
  readonly nodes: ReadonlyMap<string, TraversalNode>;
  /** componentId -> state key of its first (therefore shortest, lexicographically best) discovery. */
  readonly componentFirstSeen: ReadonlyMap<string, string>;
}

export type EdgePredicate = (dependency: Dependency, phase: TraversalPhase) => boolean;

export function traversalStateKey(state: TraversalState): string {
  return state.phase + ":" + state.componentId;
}

/**
 * Deterministic BFS over the two-state expansion. No path enumeration and no
 * recursion: each state is expanded at most once, so cycles terminate.
 */
export function reachableStates(
  graph: DependencyGraph,
  rootComponentId: string,
  isTraversable: EdgePredicate,
): ReachabilityResult {
  const nodes = new Map<string, TraversalNode>();
  const componentFirstSeen = new Map<string, string>();
  const queue: string[] = [];

  const rootState: TraversalState = { componentId: rootComponentId, phase: "INITIAL" };
  const rootKey = traversalStateKey(rootState);
  nodes.set(rootKey, { state: rootState, parentKey: null, viaDependency: null });
  queue.push(rootKey);

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const currentKey = queue[cursor];
    if (currentKey === undefined) break;
    const current = nodes.get(currentKey);
    if (current === undefined) continue;
    const outgoing = graph.byProvider.get(current.state.componentId);
    if (outgoing === undefined) continue;

    for (const dependency of outgoing) {
      if (!isTraversable(dependency, current.state.phase)) continue;
      const nextState: TraversalState = {
        componentId: dependency.consumer_id,
        phase: "DOWNSTREAM",
      };
      const nextKey = traversalStateKey(nextState);
      if (nodes.has(nextKey)) continue;
      nodes.set(nextKey, { state: nextState, parentKey: currentKey, viaDependency: dependency });
      if (nextState.componentId !== rootComponentId && !componentFirstSeen.has(nextState.componentId)) {
        componentFirstSeen.set(nextState.componentId, nextKey);
      }
      queue.push(nextKey);
    }
  }

  return { nodes, componentFirstSeen };
}
