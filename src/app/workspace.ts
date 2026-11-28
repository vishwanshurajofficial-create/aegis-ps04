import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  AegisError,
  type Change,
  type ChangeImpactResult,
  type Component,
  type Dataset,
  type Dependency,
  classifyEdgeRisk,
  createChangeProof,
  createCounterfactualEngine,
  createImpactEngine,
  findDependencyCycles,
  readParticipantWorkbook,
  reconcileTelemetry,
  renderChangeProofMarkdown,
  renderTelemetryMarkdown,
  validateDataset,
  validateScenario,
  type ChangeProof,
  type CounterfactualResult,
  type RelationshipReconciliation,
  type TelemetryReconciliationReport,
  type UncertaintyFrontierResult,
  analyzeUncertaintyFrontier,
} from "../index.js";
import type { CustomChangeInput, ScenarioInput } from "./contracts.js";

/** Application service layer: owns dataset state and calls the existing deterministic engines. */

export interface SessionRun {
  readonly id: string;
  readonly kind: "IMPORT" | "ANALYZE" | "FRONTIER" | "SCENARIO" | "PROOF" | "BENCHMARK";
  readonly target: string;
  readonly at: string;
}

export interface DatasetStatus {
  readonly loaded: boolean;
  readonly sourceName: string | null;
  readonly counts: {
    components: number;
    dependencies: number;
    telemetry: number;
    changes: number;
    rules: number;
  } | null;
  readonly validationPassed: boolean;
  readonly rulesPresent: boolean;
  readonly engineAvailable: boolean;
  readonly errors: readonly { code: string; message: string; entity: string; field: string | null; recordId: string | null }[];
}

export interface ImportResult {
  readonly accepted: boolean;
  readonly errors: DatasetStatus["errors"];
  readonly status: DatasetStatus;
}

export interface ChangeSummaryRow {
  readonly changeId: string;
  readonly componentId: string;
  readonly changeType: string;
  readonly description: string;
  readonly urgency: string;
  readonly totalAffected: number;
  readonly high: number;
  readonly degraded: number;
  readonly uncertain: number;
  readonly maxHopCount: number;
}

export interface Overview {
  readonly dataset: {
    readonly components: number;
    readonly dependencies: number;
    readonly uniqueDirectedPairs: number;
    readonly telemetryObservations: number;
    readonly changes: number;
    readonly rules: number;
  };
  readonly reconciliation: {
    readonly declaredAndObserved: number;
    readonly declaredNotObservedInSample: number;
    readonly observedNotDeclared: number;
  };
  readonly cycles: number;
  readonly uncertainDependencies: number;
  readonly riskTotalsAcrossChanges: {
    readonly high: number;
    readonly degraded: number;
    readonly uncertain: number;
  };
  readonly changeSummaries: readonly ChangeSummaryRow[];
  readonly sessionRuns: readonly SessionRun[];
}

export interface BenchmarkResult {
  readonly label: string;
  readonly mode: "PRACTICE" | "UNSEEN";
  readonly change: Change;
  readonly result: ChangeImpactResult;
  readonly datasetMutated: false;
}

export interface ProofBundle {
  readonly proof: ChangeProof;
  readonly markdown: string;
}

export interface Workspace {
  loadWorkbookFile(path: string): ImportResult;
  loadWorkbookBuffer(buffer: Uint8Array, sizeLimitBytes: number): ImportResult;
  loadDataset(dataset: Dataset, sourceName: string): DatasetStatus;
  status(): DatasetStatus;
  overview(): Overview;
  components(): readonly Component[];
  component(componentId: string): {
    component: Component;
    providers: readonly { dependency: Dependency; component: Component | null }[];
    consumers: readonly { dependency: Dependency; component: Component | null }[];
    telemetry: readonly RelationshipReconciliation[];
  };
  dependencies(): readonly Dependency[];
  dependenciesBetween(consumerId: string, providerId: string): {
    dependencies: readonly Dependency[];
    telemetry: RelationshipReconciliation | null;
  };
  changes(): readonly Change[];
  analyze(changeId: string): ChangeImpactResult;
  reconciliation(): TelemetryReconciliationReport;
  reconciliationMarkdown(): string;
  frontier(changeId: string): UncertaintyFrontierResult;
  evaluateScenario(changeId: string, scenario: ScenarioInput): CounterfactualResult;
  generateProof(changeId: string, scenario: ScenarioInput | undefined): ProofBundle;
  runBenchmark(mode: "PRACTICE" | "UNSEEN", changeId: string | undefined, customChange: CustomChangeInput | undefined): BenchmarkResult;
  sessionRuns(): readonly SessionRun[];
}

function nowStamp(): string {
  return new Date().toISOString();
}

function uniqueDirectedPairs(dependencies: readonly Dependency[]): number {
  const pairs = new Set<string>();
  for (const dependency of dependencies) pairs.add(dependency.provider_id + ">" + dependency.consumer_id);
  return pairs.size;
}

function summarize(result: ChangeImpactResult): Omit<ChangeSummaryRow, "changeId" | "componentId" | "changeType" | "description" | "urgency"> {
  return {
    totalAffected: result.summary.totalAffected,
    high: result.summary.high,
    degraded: result.summary.degraded,
    uncertain: result.summary.uncertain,
    maxHopCount: result.summary.maxHopCount,
  };
}

export function createWorkspace(): Workspace {
  let dataset: Dataset | null = null;
  let sourceName: string | null = null;
  let loadErrors: DatasetStatus["errors"] = [];
  const runs: SessionRun[] = [];
  const analysisCache = new Map<string, ChangeImpactResult>();
  const frontierCache = new Map<string, UncertaintyFrontierResult>();
  let reconciliationCache: TelemetryReconciliationReport | null = null;

  function record(kind: SessionRun["kind"], target: string): void {
    runs.unshift({ id: randomUUID(), kind, target, at: nowStamp() });
    if (runs.length > 50) runs.length = 50;
  }

  function requireDataset(): Dataset {
    if (dataset === null) {
      throw new AegisError("INVALID_RECORD", "No dataset is loaded", { entity: "Dataset" });
    }
    return dataset;
  }

  function clearCaches(): void {
    analysisCache.clear();
    frontierCache.clear();
    reconciliationCache = null;
  }

  function statusOf(loadedDataset: Dataset | null, name: string | null, errors: DatasetStatus["errors"]): DatasetStatus {
    return {
      loaded: loadedDataset !== null,
      sourceName: name,
      counts: loadedDataset === null
        ? null
        : {
            components: loadedDataset.components.length,
            dependencies: loadedDataset.dependencies.length,
            telemetry: loadedDataset.telemetry.length,
            changes: loadedDataset.changes.length,
            rules: loadedDataset.rules.length,
          },
      validationPassed: loadedDataset !== null,
      rulesPresent: loadedDataset !== null && loadedDataset.rules.length === 6,
      engineAvailable: true,
      errors,
    };
  }

  function adopt(next: Dataset, name: string): DatasetStatus {
    dataset = next;
    sourceName = name;
    loadErrors = [];
    clearCaches();
    record("IMPORT", name);
    return statusOf(dataset, sourceName, loadErrors);
  }

  return {
    loadWorkbookFile(path: string): ImportResult {
      try {
        const loaded = readParticipantWorkbook(path);
        return { accepted: true, errors: [], status: adopt(loaded, path.split("/").pop() ?? "workbook.xlsx") };
      } catch (error) {
        const described = describeError(error);
        loadErrors = [described];
        return { accepted: false, errors: [described], status: statusOf(dataset, sourceName, loadErrors) };
      }
    },

    loadWorkbookBuffer(buffer: Uint8Array, sizeLimitBytes: number): ImportResult {
      if (buffer.byteLength > sizeLimitBytes) {
        const described = { code: "INVALID_RECORD", message: "Workbook exceeds the size limit", entity: "Dataset", field: null, recordId: null };
        loadErrors = [described];
        return { accepted: false, errors: [described], status: statusOf(dataset, sourceName, loadErrors) };
      }
      // The workbook adapter reads from disk, so stage a random temp file and always remove it.
      const directory = mkdtempSync(join(tmpdir(), "aegis-import-"));
      const path = join(directory, "import.xlsx");
      try {
        writeFileSync(path, buffer);
        const loaded = readParticipantWorkbook(path);
        return { accepted: true, errors: [], status: adopt(loaded, "imported-workbook.xlsx") };
      } catch (error) {
        const described = describeError(error);
        loadErrors = [described];
        return { accepted: false, errors: [described], status: statusOf(dataset, sourceName, loadErrors) };
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },

    loadDataset(next: Dataset, name: string): DatasetStatus {
      return adopt(validateDataset(next), name);
    },

    status(): DatasetStatus {
      return statusOf(dataset, sourceName, loadErrors);
    },

    overview(): Overview {
      const current = requireDataset();
      const engine = createImpactEngine(current);
      const reconciliationReport = reconcileTelemetry(current);
      const changeSummaries: ChangeSummaryRow[] = current.changes.map((change) => {
        const result = engine.analyzeChange(change.change_id);
        return {
          changeId: change.change_id,
          componentId: change.component_id,
          changeType: change.change_type,
          description: change.description,
          urgency: change.urgency,
          ...summarize(result),
        };
      });
      const riskTotals = { high: 0, degraded: 0, uncertain: 0 };
      for (const row of changeSummaries) {
        riskTotals.high += row.high;
        riskTotals.degraded += row.degraded;
        riskTotals.uncertain += row.uncertain;
      }
      return {
        dataset: {
          components: current.components.length,
          dependencies: current.dependencies.length,
          uniqueDirectedPairs: uniqueDirectedPairs(current.dependencies),
          telemetryObservations: current.telemetry.length,
          changes: current.changes.length,
          rules: current.rules.length,
        },
        reconciliation: {
          declaredAndObserved: reconciliationReport.summary.declaredAndObservedPairs,
          declaredNotObservedInSample: reconciliationReport.summary.declaredNotObservedInSamplePairs,
          observedNotDeclared: reconciliationReport.summary.observedNotDeclaredPairs,
        },
        cycles: findDependencyCycles(current).length,
        uncertainDependencies: current.dependencies.filter((dependency) => classifyEdgeRisk(dependency) === "Uncertain").length,
        riskTotalsAcrossChanges: riskTotals,
        changeSummaries,
        sessionRuns: [...runs],
      };
    },

    components(): readonly Component[] {
      return requireDataset().components;
    },

    component(componentId: string) {
      const current = requireDataset();
      const found = current.components.find((component) => component.component_id === componentId);
      if (found === undefined) {
        throw new AegisError("UNKNOWN_COMPONENT", "Unknown component \"" + componentId + "\"", {
          entity: "Component",
          field: "component_id",
          recordId: componentId,
        });
      }
      const byId = new Map(current.components.map((component) => [component.component_id, component] as const));
      const providers = current.dependencies
        .filter((dependency) => dependency.consumer_id === componentId)
        .map((dependency) => ({ dependency, component: byId.get(dependency.provider_id) ?? null }));
      const consumers = current.dependencies
        .filter((dependency) => dependency.provider_id === componentId)
        .map((dependency) => ({ dependency, component: byId.get(dependency.consumer_id) ?? null }));
      const telemetry = reconcileTelemetry(current).relationships.filter(
        (relationship) => relationship.consumerId === componentId || relationship.providerId === componentId,
      );
      return { component: found, providers, consumers, telemetry };
    },

    dependencies(): readonly Dependency[] {
      return requireDataset().dependencies;
    },

    dependenciesBetween(consumerId: string, providerId: string) {
      const current = requireDataset();
      const dependencies = current.dependencies.filter(
        (dependency) => dependency.consumer_id === consumerId && dependency.provider_id === providerId,
      );
      const relationship = reconcileTelemetry(current).relationships.find(
        (item) => item.consumerId === consumerId && item.providerId === providerId,
      );
      return { dependencies, telemetry: relationship ?? null };
    },

    changes(): readonly Change[] {
      return requireDataset().changes;
    },

    analyze(changeId: string): ChangeImpactResult {
      const current = requireDataset();
      const cached = analysisCache.get(changeId);
      if (cached !== undefined) return cached;
      const result = createImpactEngine(current).analyzeChange(changeId);
      analysisCache.set(changeId, result);
      record("ANALYZE", changeId);
      return result;
    },

    reconciliation(): TelemetryReconciliationReport {
      const current = requireDataset();
      reconciliationCache ??= reconcileTelemetry(current);
      return reconciliationCache;
    },

    reconciliationMarkdown(): string {
      const current = requireDataset();
      return renderTelemetryMarkdown(this.reconciliation(), current);
    },

    frontier(changeId: string): UncertaintyFrontierResult {
      const current = requireDataset();
      const cached = frontierCache.get(changeId);
      if (cached !== undefined) return cached;
      const result = analyzeUncertaintyFrontier(current, changeId);
      frontierCache.set(changeId, result);
      record("FRONTIER", changeId);
      return result;
    },

    evaluateScenario(changeId: string, scenario: ScenarioInput): CounterfactualResult {
      const current = requireDataset();
      const validated = validateScenario(current, scenario);
      const result = createCounterfactualEngine(current).evaluate(changeId, validated);
      record("SCENARIO", validated.scenarioId + " on " + changeId);
      return result;
    },

    generateProof(changeId: string, scenario: ScenarioInput | undefined): ProofBundle {
      const current = requireDataset();
      const proof = createChangeProof(current, changeId, scenario === undefined ? {} : { scenario: validateScenario(current, scenario) });
      record("PROOF", changeId + (scenario === undefined ? " baseline" : " " + (scenario.scenarioId ?? "scenario")));
      return { proof, markdown: renderChangeProofMarkdown(proof) };
    },

    runBenchmark(mode: "PRACTICE" | "UNSEEN", changeId: string | undefined, customChange: CustomChangeInput | undefined): BenchmarkResult {
      const current = requireDataset();
      if (mode === "PRACTICE") {
        if (changeId === undefined) {
          throw new AegisError("INVALID_RECORD", "Practice mode requires a changeId", { entity: "Change", field: "change_id" });
        }
        const change = current.changes.find((item) => item.change_id === changeId);
        if (change === undefined) {
          throw new AegisError("UNKNOWN_CHANGE", "Unknown change ID \"" + changeId + "\"", {
            entity: "Change",
            field: "change_id",
            recordId: changeId,
          });
        }
        const result = createImpactEngine(current).analyzeChange(changeId);
        record("BENCHMARK", "PRACTICE " + changeId);
        return { label: "PRACTICE — OFFICIAL ENGINE OUTPUT", mode, change, result, datasetMutated: false };
      }
      if (customChange === undefined) {
        throw new AegisError("INVALID_RECORD", "Unseen mode requires a custom change", { entity: "Change", field: "change_id" });
      }
      if (current.changes.some((item) => item.change_id === customChange.change_id)) {
        throw new AegisError("DUPLICATE_CHANGE_ID", "Change ID \"" + customChange.change_id + "\" already exists; supply a new ID", {
          entity: "Change",
          field: "change_id",
          recordId: customChange.change_id,
        });
      }
      if (!current.components.some((item) => item.component_id === customChange.component_id)) {
        throw new AegisError("UNKNOWN_COMPONENT", "Unknown component \"" + customChange.component_id + "\"", {
          entity: "Change",
          field: "component_id",
          recordId: customChange.component_id,
        });
      }
      // Temporary immutable dataset: the original 36 Changes records are never overwritten.
      const change: Change = {
        change_id: customChange.change_id,
        component_id: customChange.component_id,
        change_type: customChange.change_type,
        description: customChange.description,
        urgency: customChange.urgency,
      };
      const temporary: Dataset = {
        components: current.components,
        dependencies: current.dependencies,
        changes: [...current.changes, change],
        rules: current.rules,
        telemetry: current.telemetry,
      };
      const result = createImpactEngine(validateDataset(temporary)).analyzeChange(change.change_id);
      record("BENCHMARK", "UNSEEN " + change.change_id);
      return { label: "UNSEEN INPUT — MODEL PREDICTION", mode, change, result, datasetMutated: false };
    },

    sessionRuns(): readonly SessionRun[] {
      return [...runs];
    },
  };
}

function describeError(error: unknown): { code: string; message: string; entity: string; field: string | null; recordId: string | null } {
  if (error instanceof AegisError) {
    return { code: error.code, message: error.message, entity: error.entity, field: error.field ?? null, recordId: error.recordId ?? null };
  }
  return {
    code: "INVALID_RECORD",
    message: "Workbook could not be read",
    entity: "Dataset",
    field: null,
    recordId: null,
  };
}
