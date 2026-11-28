import type { ChangeImpactResult, Dataset, Dependency } from "../domain/types.js";

export interface DependencyCycle {
  readonly componentIds: readonly string[];
  readonly edgeIds: readonly string[];
}

export interface PracticeReport {
  readonly dataset: {
    readonly components: number;
    readonly dependencies: number;
    readonly telemetry: number;
    readonly changes: number;
    readonly rules: number;
  };
  readonly summary: {
    readonly changes: number;
    readonly affectedComponents: number;
    readonly affectedMin: number;
    readonly affectedMax: number;
    readonly high: number;
    readonly degraded: number;
    readonly uncertain: number;
    readonly maxHopCount: number;
    readonly unreachableChangeIds: readonly string[];
  };
  readonly graph: {
    readonly componentsWithoutConsumers: readonly string[];
    readonly cycles: readonly DependencyCycle[];
  };
  readonly validation: { readonly ok: true; readonly issues: readonly string[] };
  readonly semantics: { readonly officialRiskUsesTelemetry: false; readonly outagePrediction: false };
  readonly results: readonly ChangeImpactResult[];
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function componentsWithoutConsumers(dataset: Dataset): readonly string[] {
  const providers = new Set(dataset.dependencies.map((dependency) => dependency.provider_id));
  return dataset.components
    .map((component) => component.component_id)
    .sort(compareText)
    .filter((componentId) => !providers.has(componentId));
}

/** Strongly connected components, plus self-loops, are the cycle definition used by the report. */
export function findDependencyCycles(dataset: Dataset): readonly DependencyCycle[] {
  const componentIds = dataset.components.map((component) => component.component_id).sort(compareText);
  const componentSet = new Set(componentIds);
  const byProvider = new Map<string, Dependency[]>();
  for (const dependency of dataset.dependencies) {
    if (!componentSet.has(dependency.consumer_id)) continue;
    const outgoing = byProvider.get(dependency.provider_id);
    if (outgoing === undefined) byProvider.set(dependency.provider_id, [dependency]);
    else outgoing.push(dependency);
  }
  for (const outgoing of byProvider.values()) {
    outgoing.sort((a, b) => compareText(a.edge_id, b.edge_id));
  }

  let nextIndex = 0;
  const indices = new Map<string, number>();
  const lowLinks = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const components: string[][] = [];

  const visit = (componentId: string): void => {
    indices.set(componentId, nextIndex);
    lowLinks.set(componentId, nextIndex);
    nextIndex += 1;
    stack.push(componentId);
    onStack.add(componentId);

    for (const dependency of byProvider.get(componentId) ?? []) {
      const consumerId = dependency.consumer_id;
      if (!indices.has(consumerId)) {
        visit(consumerId);
        lowLinks.set(componentId, Math.min(lowLinks.get(componentId) ?? 0, lowLinks.get(consumerId) ?? 0));
      } else if (onStack.has(consumerId)) {
        lowLinks.set(componentId, Math.min(lowLinks.get(componentId) ?? 0, indices.get(consumerId) ?? 0));
      }
    }

    if (lowLinks.get(componentId) !== indices.get(componentId)) return;
    const group: string[] = [];
    for (;;) {
      const member = stack.pop();
      if (member === undefined) break;
      onStack.delete(member);
      group.push(member);
      if (member === componentId) break;
    }
    components.push(group);
  };

  for (const componentId of componentIds) {
    if (!indices.has(componentId)) visit(componentId);
  }

  const cycles: DependencyCycle[] = [];
  for (const group of components) {
    const members = group.sort(compareText);
    const first = members[0];
    if (first === undefined) continue;
    const selfLoop = members.length === 1 && dataset.dependencies.some(
      (dependency) => dependency.provider_id === first && dependency.consumer_id === first,
    );
    if (members.length < 2 && !selfLoop) continue;
    const memberSet = new Set(members);
    const edgeIds = dataset.dependencies
      .filter((dependency) => memberSet.has(dependency.provider_id) && memberSet.has(dependency.consumer_id))
      .map((dependency) => dependency.edge_id)
      .sort(compareText);
    cycles.push({ componentIds: members, edgeIds });
  }
  cycles.sort((a, b) => compareText(a.componentIds.join("\u0000"), b.componentIds.join("\u0000")));
  return cycles;
}

export function buildPracticeReport(
  dataset: Dataset,
  results: readonly ChangeImpactResult[],
): PracticeReport {
  const ordered = [...results].sort((a, b) => compareText(a.changeId, b.changeId));
  const affected = ordered.map((result) => result.summary.totalAffected);
  const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

  return {
    dataset: {
      components: dataset.components.length,
      dependencies: dataset.dependencies.length,
      telemetry: dataset.telemetry.length,
      changes: dataset.changes.length,
      rules: dataset.rules.length,
    },
    summary: {
      changes: ordered.length,
      affectedComponents: sum(affected),
      affectedMin: affected.length === 0 ? 0 : Math.min(...affected),
      affectedMax: affected.length === 0 ? 0 : Math.max(...affected),
      high: sum(ordered.map((result) => result.summary.high)),
      degraded: sum(ordered.map((result) => result.summary.degraded)),
      uncertain: sum(ordered.map((result) => result.summary.uncertain)),
      maxHopCount: ordered.reduce((max, result) => Math.max(max, result.summary.maxHopCount), 0),
      unreachableChangeIds: ordered
        .filter((result) => result.summary.totalAffected === 0)
        .map((result) => result.changeId),
    },
    graph: {
      componentsWithoutConsumers: componentsWithoutConsumers(dataset),
      cycles: findDependencyCycles(dataset),
    },
    validation: { ok: true, issues: [] },
    semantics: { officialRiskUsesTelemetry: false, outagePrediction: false },
    results: ordered,
  };
}