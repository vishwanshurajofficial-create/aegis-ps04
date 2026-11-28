import type { ChangeImpactResult, ImpactEntry } from "../../domain/types.js";
import type {
  ImpactDelta,
  ImpactPath,
  ImpactSnapshot,
  PathChange,
  RiskChange,
} from "./types.js";

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function pathOf(impact: ImpactEntry): ImpactPath {
  return {
    componentId: impact.componentId,
    risk: impact.risk,
    hopCount: impact.hopCount,
    componentIds: [...impact.componentIds],
    edgeIds: [...impact.edgeIds],
  };
}

function snapshot(entries: readonly ImpactEntry[]): ImpactSnapshot {
  const result: { totalAffected: number; high: number; degraded: number; uncertain: number; maxHopCount: number } = {
    totalAffected: entries.length,
    high: 0,
    degraded: 0,
    uncertain: 0,
    maxHopCount: 0,
  };
  for (const entry of entries) {
    if (entry.risk === "High") result.high += 1;
    else if (entry.risk === "Degraded") result.degraded += 1;
    else result.uncertain += 1;
    if (entry.hopCount > result.maxHopCount) result.maxHopCount = entry.hopCount;
  }
  return result;
}

/** Compare non-root impacts only; the root is High in both analyses. */
function nonRootImpacts(result: ChangeImpactResult): ImpactEntry[] {
  return result.impacts.filter((impact) => impact.componentId !== result.root.componentId);
}

export function compareImpactResults(
  baseline: ChangeImpactResult,
  scenario: ChangeImpactResult,
): ImpactDelta {
  const beforeEntries = nonRootImpacts(baseline);
  const afterEntries = nonRootImpacts(scenario);
  const beforeById = new Map(beforeEntries.map((entry) => [entry.componentId, entry] as const));
  const afterById = new Map(afterEntries.map((entry) => [entry.componentId, entry] as const));

  const added: ImpactPath[] = [];
  const removed: ImpactPath[] = [];
  const riskChanges: RiskChange[] = [];
  const pathChanges: PathChange[] = [];

  for (const componentId of [...new Set([...beforeById.keys(), ...afterById.keys()])].sort(compareText)) {
    const before = beforeById.get(componentId);
    const after = afterById.get(componentId);
    if (before === undefined && after !== undefined) {
      added.push(pathOf(after));
      continue;
    }
    if (before !== undefined && after === undefined) {
      removed.push(pathOf(before));
      continue;
    }
    if (before === undefined || after === undefined) continue;
    if (before.risk !== after.risk) {
      riskChanges.push({ componentId, beforeRisk: before.risk, afterRisk: after.risk });
    }
    if (!sameIds(before.edgeIds, after.edgeIds) || !sameIds(before.componentIds, after.componentIds)) {
      pathChanges.push({
        componentId,
        beforeEdgeIds: [...before.edgeIds],
        afterEdgeIds: [...after.edgeIds],
        beforeComponentIds: [...before.componentIds],
        afterComponentIds: [...after.componentIds],
      });
    }
  }

  added.sort((a, b) => compareText(a.componentId, b.componentId));
  removed.sort((a, b) => compareText(a.componentId, b.componentId));
  riskChanges.sort((a, b) => compareText(a.componentId, b.componentId));
  pathChanges.sort((a, b) => compareText(a.componentId, b.componentId));

  return {
    before: snapshot(beforeEntries),
    after: snapshot(afterEntries),
    added,
    removed,
    riskChanges,
    pathChanges,
    counts: {
      added: added.length,
      removed: removed.length,
      changedRisk: riskChanges.length,
      changedPath: pathChanges.length,
    },
    affectedSetChanged: added.length > 0 || removed.length > 0,
    anyRiskChanged: riskChanges.length > 0,
    anyPathChanged: pathChanges.length > 0,
  };
}
