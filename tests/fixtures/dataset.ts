import {
  AegisError,
  createImpactEngine,
  validateDataset,
  type AegisErrorCode,
  type Change,
  type ChangeImpactResult,
  type Component,
  type Dataset,
  type Dependency,
  type Rule,
} from "../../src/index.js";
import { suppliedRules } from "./rules.js";

export interface DatasetInput {
  components: Component[];
  dependencies?: Dependency[];
  changes?: Change[];
  rules?: Rule[];
  telemetry?: Dataset["telemetry"];
}

export function makeDataset(input: DatasetInput): Dataset {
  return validateDataset({
    components: input.components,
    dependencies: input.dependencies ?? [],
    changes: input.changes ?? [],
    rules: input.rules ?? suppliedRules(),
    telemetry: input.telemetry ?? [],
  });
}

export function analyze(dataset: Dataset, changeId: string): ChangeImpactResult {
  return createImpactEngine(dataset).analyzeChange(changeId);
}

export function impactIds(result: ChangeImpactResult): string[] {
  return result.impacts.map((impact) => impact.componentId);
}

export function impactRows(result: ChangeImpactResult): string[] {
  return result.impacts.map(
    (impact) => impact.componentId + "|" + impact.risk + "|" + impact.hopCount,
  );
}

export function expectAegisError(run: () => unknown, code: AegisErrorCode): AegisError {
  try {
    run();
  } catch (error) {
    if (!(error instanceof AegisError)) throw error;
    if (error.code !== code) {
      throw new Error("expected " + code + ", got " + error.code + ": " + error.message);
    }
    return error;
  }
  throw new Error("expected AegisError " + code + ", but nothing was thrown");
}
