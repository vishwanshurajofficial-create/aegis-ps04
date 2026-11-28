#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  readParticipantWorkbook,
  reconcileTelemetry,
  renderTelemetryMarkdown,
} from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const workbookPath = process.argv[2];
if (workbookPath === undefined) {
  console.error("usage: node scripts/run-telemetry-reconciliation.mjs <PS04_Before_It_Breaks.xlsx>");
  process.exit(2);
}

function milliseconds(value) {
  return Math.round(value * 1000) / 1000;
}

try {
  const beforeMemory = process.memoryUsage();
  const totalStarted = performance.now();
  const loadStarted = performance.now();
  const dataset = readParticipantWorkbook(workbookPath);
  const loadMs = performance.now() - loadStarted;
  const loadedMemory = process.memoryUsage();

  const reconcileStarted = performance.now();
  const report = reconcileTelemetry(dataset);
  const reconcileMs = performance.now() - reconcileStarted;
  const afterMemory = process.memoryUsage();
  const totalMs = performance.now() - totalStarted;

  const outputDirectory = join(root, "reports");
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(
    join(outputDirectory, "telemetry-reconciliation.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  writeFileSync(
    join(outputDirectory, "telemetry-reconciliation.md"),
    renderTelemetryMarkdown(report, dataset),
  );

  const observationsAccounted = report.relationships.reduce(
    (total, relationship) => total + relationship.observationCount,
    0,
  );
  const runtime = {
    node: process.version,
    workbook: basename(workbookPath),
    loadMs: milliseconds(loadMs),
    reconcileMs: milliseconds(reconcileMs),
    totalMs: milliseconds(totalMs),
    heapUsedBeforeBytes: beforeMemory.heapUsed,
    heapUsedAfterLoadBytes: loadedMemory.heapUsed,
    heapUsedAfterReconcileBytes: afterMemory.heapUsed,
    rssAfterBytes: afterMemory.rss,
    observationsAccounted,
    declaredEdgesAccounted: report.relationships.reduce(
      (total, relationship) => total + relationship.declaredEdges.length,
      0,
    ),
  };
  writeFileSync(
    join(outputDirectory, "telemetry-reconciliation-runtime.json"),
    JSON.stringify(runtime, null, 2) + "\n",
  );

  console.log("Workbook:", basename(workbookPath));
  console.log("Scope:", JSON.stringify(report.scope));
  console.log("Summary:", JSON.stringify(report.summary));
  console.log("Declared-and-observed pairs:", report.summary.declaredAndObservedPairs);
  console.log("Declared-not-observed pairs:", report.summary.declaredNotObservedInSamplePairs);
  console.log("Observed-not-declared pairs:", report.summary.observedNotDeclaredPairs);
  console.log("Observations accounted:", observationsAccounted);
  console.log("Wrote reports/telemetry-reconciliation.json, .md, and -runtime.json");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
