import { describe, expect, it } from "vitest";
import {
  aggregateObservations,
  buildPracticeReport,
  buildTelemetryReconciliationReport,
  createImpactEngine,
  createTelemetryExplorer,
  nearestRankPercentile,
  reconcileTelemetry,
  renderTelemetryMarkdown,
  validateDataset,
  type Dataset,
  type TelemetryReconciliationReport,
} from "../src/index.js";
import { change } from "./fixtures/changes.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { makeDataset, expectAegisError } from "./fixtures/dataset.js";
import { suppliedRules } from "./fixtures/rules.js";
import { observation } from "./fixtures/telemetry.js";

function dataset(
  dependencies: ReturnType<typeof dependency>[],
  telemetry: Dataset["telemetry"],
  changes: ReturnType<typeof change>[] = [],
): Dataset {
  return makeDataset({
    components: components("S001", "S002", "S003", "S004"),
    dependencies,
    telemetry,
    changes,
  });
}

function relationship(
  report: TelemetryReconciliationReport,
  consumerId: string,
  providerId: string,
): TelemetryReconciliationReport["relationships"][number] {
  const found = report.relationships.find(
    (candidate) => candidate.consumerId === consumerId && candidate.providerId === providerId,
  );
  if (found === undefined) throw new Error("missing relationship " + consumerId + " -> " + providerId);
  return found;
}

describe("telemetry reconciliation direction", () => {
  it("matches exact directed pairs and keeps opposite directions separate", () => {
    const report = reconcileTelemetry(dataset(
      [
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
        dependency("L002", "S001", "S002", "Auth", "Soft", "Observed"),
      ],
      [
        observation("OBS001", "S002", "S001", { calls: 7 }),
        observation("OBS002", "S001", "S002", { calls: 3 }),
      ],
    ));

    expect(report.summary).toEqual({
      declaredAndObservedPairs: 2,
      declaredNotObservedInSamplePairs: 0,
      observedNotDeclaredPairs: 0,
      totalReconciledPairs: 2,
    });
    expect(relationship(report, "S002", "S001").status).toBe("DECLARED_AND_OBSERVED");
    expect(relationship(report, "S001", "S002").status).toBe("DECLARED_AND_OBSERVED");
    expect(report.disclaimers).toEqual({
      telemetryProvesDependency: false,
      absenceOfObservationProvesAbsence: false,
      observedUndeclaredCreatesOfficialEdge: false,
      absenceOfObservedOnlyProvesCompleteness: false,
      realOutagePrediction: false,
    });
    expect(report.relationships[0]?.consumerId).toBe("S001");
    expect(report.relationships[1]?.consumerId).toBe("S002");
  });

  it("does not match a reversed observation to a declared pair", () => {
    const report = reconcileTelemetry(dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [observation("OBS001", "S001", "S002")],
    ));

    expect(report.summary).toEqual({
      declaredAndObservedPairs: 0,
      declaredNotObservedInSamplePairs: 1,
      observedNotDeclaredPairs: 1,
      totalReconciledPairs: 2,
    });
    expect(relationship(report, "S002", "S001").status).toBe("DECLARED_NOT_OBSERVED_IN_SAMPLE");
    expect(relationship(report, "S002", "S001").observationCount).toBe(0);
    expect(relationship(report, "S001", "S002").status).toBe("OBSERVED_NOT_DECLARED");
    expect(relationship(report, "S001", "S002").declaredEdges).toEqual([]);
  });

  it("classifies declared-only and observed-only pairs without inventing edges", () => {
    const report = reconcileTelemetry(dataset(
      [dependency("L001", "S002", "S001", null, null, null)],
      [observation("OBS001", "S003", "S001")],
    ));
    const declaredOnly = relationship(report, "S002", "S001");
    const observedOnly = relationship(report, "S003", "S001");

    expect(declaredOnly.status).toBe("DECLARED_NOT_OBSERVED_IN_SAMPLE");
    expect(declaredOnly.observationCount).toBe(0);
    expect(declaredOnly.latencyMs).toEqual({ min: null, max: null, mean: null, median: null, p95: null });
    expect(declaredOnly.firstObservedAt).toBeNull();
    expect(observedOnly.status).toBe("OBSERVED_NOT_DECLARED");
    expect(observedOnly.declaredEdges).toEqual([]);
    expect(observedOnly.observationCount).toBe(1);
    expect(declaredOnly.declaredEdges[0]?.contract_type).toBeNull();
    expect(declaredOnly.declaredEdges[0]?.strength).toBeNull();
    expect(declaredOnly.declaredEdges[0]?.evidence).toBeNull();
  });
});

describe("telemetry reconciliation parallel dependencies", () => {
  it("preserves every declared edge and does not infer a contract from telemetry", () => {
    const report = reconcileTelemetry(dataset(
      [
        dependency("L002", "S002", "S001", "Auth", "Soft", "Inferred"),
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      ],
      [observation("OBS001", "S002", "S001")],
    ));
    const pair = relationship(report, "S002", "S001");

    expect(pair.status).toBe("DECLARED_AND_OBSERVED");
    expect(pair.declaredEdges.map((edge) => edge.edge_id)).toEqual(["L001", "L002"]);
    expect(pair.declaredEdges.map((edge) => edge.contract_type)).toEqual(["API", "Auth"]);
    expect("contract_type" in pair).toBe(false);
  });
});

describe("telemetry aggregation", () => {
  it("aggregates observation counts, reported calls, statuses, latency, and timestamps", () => {
    const report = reconcileTelemetry(dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [
        observation("OBS003", "S002", "S001", {
          timestamp: "2026-11-28 12:00:00", calls: 5, status: "OK", latency_ms: 10,
        }),
        observation("OBS001", "S002", "S001", {
          timestamp: "2026-11-28 14:00:00", calls: 7, status: "Retry", latency_ms: 30,
        }),
        observation("OBS004", "S002", "S001", {
          timestamp: "2026-11-28 10:00:00", calls: 13, status: "OK", latency_ms: 40,
        }),
        observation("OBS002", "S002", "S001", {
          timestamp: "2026-11-28 11:00:00", calls: 11, status: "Timeout", latency_ms: 20,
        }),
      ],
    ));
    const pair = relationship(report, "S002", "S001");

    expect(pair.observationCount).toBe(4);
    expect(pair.observationIds).toEqual(["OBS001", "OBS002", "OBS003", "OBS004"]);
    expect(pair.totalReportedCalls).toBe(36);
    expect(pair.statusObservationCounts).toEqual({ OK: 2, Retry: 1, Timeout: 1 });
    expect(pair.reportedCallsByStatus).toEqual({ OK: 18, Retry: 7, Timeout: 11 });
    expect(pair.latencyMs).toEqual({ min: 10, max: 40, mean: 25, median: 25, p95: 40 });
    expect(pair.firstObservedAt).toBe("2026-11-28 10:00:00");
    expect(pair.lastObservedAt).toBe("2026-11-28 14:00:00");
  });

  it("uses the nearest-rank p95 method and an exact median", () => {
    const values = Array.from({ length: 20 }, (_, index) => index + 1);
    expect(nearestRankPercentile(values, 0.95)).toBe(19);
    expect(nearestRankPercentile([], 0.95)).toBeNull();
    expect(aggregateObservations([]).latencyMs).toEqual({
      min: null, max: null, mean: null, median: null, p95: null,
    });
    expect(aggregateObservations([]).observationIds).toEqual([]);
  });

  it("returns explicit nulls for a declared pair with no observations", () => {
    const report = reconcileTelemetry(dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [],
    ));
    const pair = relationship(report, "S002", "S001");

    expect(pair.observationCount).toBe(0);
    expect(pair.totalReportedCalls).toBe(0);
    expect(pair.statusObservationCounts).toEqual({ OK: 0, Retry: 0, Timeout: 0 });
    expect(pair.reportedCallsByStatus).toEqual({ OK: 0, Retry: 0, Timeout: 0 });
    expect(pair.latencyMs).toEqual({ min: null, max: null, mean: null, median: null, p95: null });
    expect(pair.firstObservedAt).toBeNull();
    expect(pair.lastObservedAt).toBeNull();
  });
});

describe("telemetry reconciliation scope and determinism", () => {
  it("accounts for every record and orders relationships and edges deterministically", () => {
    const dependencies = [
      dependency("L004", "S004", "S001", "Data", "Hard", "Confirmed"),
      dependency("L003", "S002", "S001", "Auth", "Soft", "Inferred"),
      dependency("L002", "S002", "S001", "API", "Hard", "Confirmed"),
      dependency("L001", "S003", "S002", "Event", "Soft", "Observed"),
    ];
    const telemetry = [
      observation("OBS004", "S004", "S001"),
      observation("OBS003", "S002", "S001"),
      observation("OBS002", "S003", "S002"),
      observation("OBS001", "S002", "S001"),
    ];
    const forward = reconcileTelemetry(dataset(dependencies, telemetry));
    const reverse = reconcileTelemetry(dataset([...dependencies].reverse(), [...telemetry].reverse()));

    expect(forward.scope).toEqual({
      declaredDependencyCount: 4,
      declaredUniquePairCount: 3,
      telemetryObservationCount: 4,
      observedUniquePairCount: 3,
    });
    expect(forward.summary).toEqual({
      declaredAndObservedPairs: 3,
      declaredNotObservedInSamplePairs: 0,
      observedNotDeclaredPairs: 0,
      totalReconciledPairs: 3,
    });
    expect(forward.relationships.reduce((total, pair) => total + pair.observationCount, 0)).toBe(4);
    expect(forward.relationships.reduce((total, pair) => total + pair.declaredEdges.length, 0)).toBe(4);
    expect(forward.relationships.map((pair) => pair.consumerId + "->" + pair.providerId)).toEqual([
      "S002->S001",
      "S003->S002",
      "S004->S001",
    ]);
    expect(relationship(forward, "S002", "S001").declaredEdges.map((edge) => edge.edge_id)).toEqual(["L002", "L003"]);
    expect(JSON.stringify(forward)).toBe(JSON.stringify(reverse));
    expect(JSON.stringify(reconcileTelemetry(dataset(dependencies, telemetry)))).toBe(JSON.stringify(forward));
  });
});

describe("telemetry evidence explorer", () => {
  it("returns exact-pair evidence, including parallel edges and sorted observations", () => {
    const explorer = createTelemetryExplorer(dataset(
      [
        dependency("L002", "S002", "S001", "Auth", "Soft", "Inferred"),
        dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      ],
      [
        observation("OBS002", "S002", "S001", { calls: 2 }),
        observation("OBS001", "S002", "S001", { calls: 1 }),
      ],
    ));
    const evidence = explorer.getRelationshipEvidence("S002", "S001");

    expect(evidence.found).toBe(true);
    expect(evidence.status).toBe("DECLARED_AND_OBSERVED");
    expect(evidence.declaredEdges.map((edge) => edge.edge_id)).toEqual(["L001", "L002"]);
    expect(evidence.observations.map((record) => record.observation_id)).toEqual(["OBS001", "OBS002"]);
  });

  it("finds an observed-only pair but does not fabricate declared edges", () => {
    const explorer = createTelemetryExplorer(dataset([], [observation("OBS001", "S003", "S001")]));
    const evidence = explorer.getRelationshipEvidence("S003", "S001");

    expect(evidence.found).toBe(true);
    expect(evidence.status).toBe("OBSERVED_NOT_DECLARED");
    expect(evidence.declaredEdges).toEqual([]);
    expect(evidence.observations.map((record) => record.observation_id)).toEqual(["OBS001"]);
  });

  it("returns an empty not-found result for an absent or reversed pair", () => {
    const explorer = createTelemetryExplorer(dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [observation("OBS001", "S002", "S001")],
    ));

    expect(explorer.getRelationshipEvidence("S001", "S002")).toEqual({
      found: false,
      consumerId: "S001",
      providerId: "S002",
      status: null,
      declaredEdges: [],
      observations: [],
    });
  });
});

describe("telemetry reconciliation isolation", () => {
  it("does not change official R1-R6 results or mutate the dataset", () => {
    const dependencies = [
      dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
      dependency("L002", "S003", "S002", "Event", "Soft", "Confirmed"),
    ];
    const changes = [change("CH001", "S001"), change("CH002", "S002"), change("CH003", "S003")];
    const base = dataset(dependencies, [], changes);
    const before = changes.map((record) => createImpactEngine(base).analyzeChange(record.change_id));
    const beforePractice = buildPracticeReport(base, before);
    const snapshot = JSON.stringify(base);
    const noisy = dataset(dependencies, [
      observation("OBS001", "S002", "S001", { calls: 9999, status: "Timeout", latency_ms: 5000 }),
      observation("OBS002", "S001", "S002", { calls: 20, status: "Retry", latency_ms: 1 }),
    ], changes);
    const after = changes.map((record) => createImpactEngine(noisy).analyzeChange(record.change_id));
    const afterPractice = buildPracticeReport(noisy, after);

    expect(after).toEqual(before);
    expect(afterPractice.results).toEqual(beforePractice.results);
    expect(afterPractice.summary).toEqual(beforePractice.summary);
    expect(reconcileTelemetry(noisy).summary.observedNotDeclaredPairs).toBe(1);
    expect(JSON.stringify(base)).toBe(snapshot);
    expect(noisy.dependencies).toEqual(base.dependencies);
  });

  it("does not create an official edge from telemetry", () => {
    const telemetryOnly = makeDataset({
      components: components("S001", "S002"),
      dependencies: [],
      changes: [change("CH001", "S001")],
      telemetry: [observation("OBS001", "S002", "S001")],
    });

    expect(createImpactEngine(telemetryOnly).analyzeChange("CH001").summary.totalAffected).toBe(0);
    expect(reconcileTelemetry(telemetryOnly).summary.observedNotDeclaredPairs).toBe(1);
  });
});

describe("telemetry validation and Markdown report", () => {
  it("rejects an invalid telemetry status at the dataset boundary", () => {
    const input = {
      components: components("S001", "S002"),
      dependencies: [],
      changes: [],
      rules: suppliedRules(),
      telemetry: [{ ...observation("OBS001", "S002", "S001"), status: "ERROR" }],
    };
    const error = expectAegisError(() => validateDataset(input), "INVALID_ENUM");
    expect(error.entity).toBe("Telemetry");
    expect(error.field).toBe("status");
  });

  it("renders a deterministic Markdown report with exact classifications and caveats", () => {
    const report = reconcileTelemetry(dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [
        observation("OBS001", "S002", "S001", { status: "OK", calls: 10 }),
        observation("OBS002", "S003", "S001", { status: "Timeout", calls: 4 }),
      ],
    ));
    const datasetForReport = dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [
        observation("OBS001", "S002", "S001", { status: "OK", calls: 10 }),
        observation("OBS002", "S003", "S001", { status: "Timeout", calls: 4 }),
      ],
    );
    const markdown = renderTelemetryMarkdown(report, datasetForReport);

    expect(markdown).toContain("Evidence-based reconciliation of the supplied synthetic dependency and telemetry records.");
    expect(markdown).toContain("DECLARED_AND_OBSERVED");
    expect(markdown).toContain("OBSERVED_NOT_DECLARED");
    expect(markdown).toContain("These pairs are candidates only");
    expect(markdown).toContain("not confirmed contractual dependencies");
    expect(markdown).toContain("never inserted into the official R1-R6 graph");
    expect(markdown).toBe(renderTelemetryMarkdown(report, datasetForReport));
  });

  it("rejects a duplicated pair instead of silently repairing the report", () => {
    const input = dataset(
      [dependency("L001", "S002", "S001", "API", "Hard", "Confirmed")],
      [observation("OBS001", "S002", "S001")],
    );
    const pair = reconcileTelemetry(input).relationships[0];
    if (pair === undefined) throw new Error("expected a relationship fixture");

    expect(() => buildTelemetryReconciliationReport(input, [pair, pair]))
      .toThrow("duplicate pair");
  });
});
