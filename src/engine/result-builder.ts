import type { ChangeImpactResult, ImpactEntry } from "../domain/types.js";

const COMPONENT_ORDER = (a: ImpactEntry, b: ImpactEntry): number =>
  a.componentId < b.componentId ? -1 : a.componentId > b.componentId ? 1 : 0;

export function buildResult(
  changeId: string,
  rootComponentId: string,
  entries: readonly ImpactEntry[],
): ChangeImpactResult {
  const impacts = [...entries].sort(COMPONENT_ORDER);
  const summary = { totalAffected: impacts.length, high: 0, degraded: 0, uncertain: 0, maxHopCount: 0 };
  for (const impact of impacts) {
    if (impact.risk === "High") summary.high += 1;
    else if (impact.risk === "Degraded") summary.degraded += 1;
    else summary.uncertain += 1;
    if (impact.hopCount > summary.maxHopCount) summary.maxHopCount = impact.hopCount;
  }

  return {
    changeId,
    root: {
      componentId: rootComponentId,
      risk: "High",
      hopCount: 0,
      componentIds: [rootComponentId],
      edgeIds: [],
    },
    impacts,
    summary,
    semantics: {
      direction: "provider-to-consumer",
      pathRule: "weakest-edge",
      alternativePathRule: "strongest-path-wins",
      outagePrediction: false,
    },
  };
}
