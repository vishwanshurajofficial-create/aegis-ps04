import { createHash } from "node:crypto";
import type { Change, ChangeImpactResult, Dataset, Dependency } from "../../domain/types.js";
import type { ImpactDelta, CounterfactualScenario, ScenarioOperation } from "../uncertainty/types.js";

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => compareText(key(a), key(b)));
}

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value !== null && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort(compareText)) {
      const child = (value as Record<string, unknown>)[key];
      if (child !== undefined) output[key] = normalize(child);
    }
    return output;
  }
  return value;
}

/** Canonical JSON used only for stable fingerprints, never for report ordering. */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(normalize(value));
}

export function sha256(value: unknown): string {
  return createHash("sha256").update(canonicalStringify(value), "utf8").digest("hex");
}

function canonicalDependencies(dependencies: readonly Dependency[]): Dependency[] {
  return sortedBy(dependencies, (dependency) => dependency.edge_id);
}

export function fingerprintDataset(dataset: Dataset): string {
  return sha256({
    components: sortedBy(dataset.components, (component) => component.component_id),
    dependencies: canonicalDependencies(dataset.dependencies),
    changes: sortedBy(dataset.changes, (change) => change.change_id),
    rules: sortedBy(dataset.rules, (rule) => rule.rule),
    telemetry: sortedBy(dataset.telemetry, (observation) => observation.observation_id),
  });
}

export function fingerprintRules(dataset: Dataset): string {
  return sha256(sortedBy(dataset.rules, (rule) => rule.rule));
}

function canonicalOperations(operations: readonly ScenarioOperation[]): ScenarioOperation[] {
  return [...operations].sort((a, b) => {
    const edge = compareText(a.edgeId, b.edgeId);
    return edge !== 0 ? edge : compareText(a.type, b.type);
  });
}

export function fingerprintScenario(scenario: CounterfactualScenario): string {
  return sha256({
    scenarioId: scenario.scenarioId,
    title: scenario.title,
    description: scenario.description,
    operations: canonicalOperations(scenario.operations),
  });
}

export interface AnalysisFingerprintInput {
  readonly datasetFingerprint: string;
  readonly rulesFingerprint: string;
  readonly scenarioFingerprint: string | null;
  readonly change: Change;
  readonly baseline: ChangeImpactResult;
  readonly counterfactual: ChangeImpactResult | null;
  readonly delta: ImpactDelta | null;
  readonly assumptions: readonly ScenarioOperation[];
}

export function fingerprintAnalysis(input: AnalysisFingerprintInput): string {
  return sha256({
    datasetFingerprint: input.datasetFingerprint,
    rulesFingerprint: input.rulesFingerprint,
    scenarioFingerprint: input.scenarioFingerprint,
    change: input.change,
    baseline: input.baseline,
    counterfactual: input.counterfactual,
    delta: input.delta,
    assumptions: canonicalOperations(input.assumptions),
  });
}
