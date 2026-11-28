import type { Dataset } from "../domain/types.js";
import { buildAdjacency, type DependencyGraph } from "./adjacency.js";

export function buildGraph(dataset: Dataset): DependencyGraph {
  return {
    byProvider: buildAdjacency(dataset.dependencies),
    componentIds: new Set(dataset.components.map((component) => component.component_id)),
  };
}
