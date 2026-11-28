import type { Dependency } from "../domain/types.js";
import type { TraversalNode } from "../graph/reachability.js";

export interface PathSelection {
  readonly componentIds: string[];
  readonly edgeIds: string[];
  readonly pathDependencies: Dependency[];
  readonly hopCount: number;
}

/**
 * Reconstructs the BFS tree path for a first-discovered target. BFS already
 * applied the deterministic ordering: shortest first, then edge-ID lexical
 * (sorted adjacency). Equal edge sequences imply equal paths because edge IDs
 * are unique, so no separate component-ID tie-break can ever be needed.
 */
export function reconstructPath(
  targetKey: string,
  nodes: ReadonlyMap<string, TraversalNode>,
): PathSelection {
  const componentIds: string[] = [];
  const edgeIds: string[] = [];
  const pathDependencies: Dependency[] = [];

  let key: string | null = targetKey;
  let guard = 0;
  while (key !== null) {
    const node = nodes.get(key);
    if (node === undefined) {
      throw new Error("AEGIS internal error: missing traversal node " + key);
    }
    componentIds.push(node.state.componentId);
    if (node.viaDependency !== null) {
      edgeIds.push(node.viaDependency.edge_id);
      pathDependencies.push(node.viaDependency);
    }
    key = node.parentKey;
    guard += 1;
    if (guard > nodes.size) {
      throw new Error("AEGIS internal error: traversal parent cycle");
    }
  }

  componentIds.reverse();
  edgeIds.reverse();
  pathDependencies.reverse();
  return { componentIds, edgeIds, pathDependencies, hopCount: edgeIds.length };
}
