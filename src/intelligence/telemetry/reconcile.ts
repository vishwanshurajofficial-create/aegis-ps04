import type { Dataset, Dependency, TelemetryObservation } from "../../domain/types.js";
import { aggregateObservations, emptyTelemetryAggregate } from "./aggregate-observations.js";
import { buildDeclaredPairIndex, buildObservedPairIndex } from "./pair-index.js";
import { buildTelemetryReconciliationReport } from "./report-builder.js";
import { compareText } from "./statistics.js";
import type {
  ReconciliationStatus,
  RelationshipReconciliation,
  TelemetryExplorer,
  TelemetryReconciliationReport,
  TelemetryRelationshipEvidence,
} from "./types.js";

function pairUnion(
  declared: ReadonlyMap<string, ReadonlyMap<string, unknown>>,
  observed: ReadonlyMap<string, ReadonlyMap<string, unknown>>,
): string[] {
  return [...new Set([...declared.keys(), ...observed.keys()])].sort(compareText);
}

function providerUnion(
  declared: ReadonlyMap<string, unknown> | undefined,
  observed: ReadonlyMap<string, unknown> | undefined,
): string[] {
  return [...new Set([...(declared?.keys() ?? []), ...(observed?.keys() ?? [])])].sort(compareText);
}

function statusFor(declared: boolean, observed: boolean): ReconciliationStatus {
  if (declared && observed) return "DECLARED_AND_OBSERVED";
  if (declared) return "DECLARED_NOT_OBSERVED_IN_SAMPLE";
  return "OBSERVED_NOT_DECLARED";
}

export function reconcileTelemetry(dataset: Dataset): TelemetryReconciliationReport {
  const declared = buildDeclaredPairIndex(dataset.dependencies);
  const observed = buildObservedPairIndex(dataset.telemetry);
  const relationships: RelationshipReconciliation[] = [];

  for (const consumerId of pairUnion(declared, observed)) {
    const declaredByProvider = declared.get(consumerId);
    const observedByProvider = observed.get(consumerId);
    for (const providerId of providerUnion(declaredByProvider, observedByProvider)) {
      const declaredPair = declaredByProvider?.get(providerId);
      const observedPair = observedByProvider?.get(providerId);
      const aggregate = observedPair === undefined
        ? emptyTelemetryAggregate()
        : aggregateObservations(observedPair.observations);
      relationships.push({
        ...aggregate,
        consumerId,
        providerId,
        status: statusFor(declaredPair !== undefined, observedPair !== undefined),
        declaredEdges: [...(declaredPair?.dependencies ?? [])],
      });
    }
  }

  return buildTelemetryReconciliationReport(dataset, relationships);
}

function evidenceStatus(declared: boolean, observed: boolean): ReconciliationStatus | null {
  if (declared || observed) return statusFor(declared, observed);
  return null;
}

export function createTelemetryExplorer(dataset: Dataset): TelemetryExplorer {
  const declared = buildDeclaredPairIndex(dataset.dependencies);
  const observed = buildObservedPairIndex(dataset.telemetry);

  return {
    getRelationshipEvidence(consumerId: string, providerId: string): TelemetryRelationshipEvidence {
      const declaredEdges: readonly Dependency[] = [
        ...(declared.get(consumerId)?.get(providerId)?.dependencies ?? []),
      ];
      const observations: readonly TelemetryObservation[] = [
        ...(observed.get(consumerId)?.get(providerId)?.observations ?? []),
      ];
      const found = declaredEdges.length > 0 || observations.length > 0;
      return {
        found,
        consumerId,
        providerId,
        status: evidenceStatus(declaredEdges.length > 0, observations.length > 0),
        declaredEdges,
        observations,
      };
    },
  };
}
