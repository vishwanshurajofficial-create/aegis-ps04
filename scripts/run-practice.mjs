#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildPracticeReport,
  createImpactEngine,
  readParticipantWorkbook,
} from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const workbookPath = process.argv[2];
if (workbookPath === undefined) {
  console.error("usage: node scripts/run-practice.mjs <PS04_Before_It_Breaks.xlsx>");
  process.exit(2);
}

function milliseconds(value) {
  return Math.round(value * 1000) / 1000;
}

try {
  const beforeMemory = process.memoryUsage();
  const started = performance.now();
  const loadStarted = performance.now();
  const dataset = readParticipantWorkbook(workbookPath);
  const loadMs = performance.now() - loadStarted;
  const loadedMemory = process.memoryUsage();

  const engine = createImpactEngine(dataset);
  const results = [];
  const perChangeMs = new Map();
  const analysisStarted = performance.now();
  for (const change of dataset.changes) {
    const changeStarted = performance.now();
    results.push(engine.analyzeChange(change.change_id));
    perChangeMs.set(change.change_id, milliseconds(performance.now() - changeStarted));
  }
  const analysisMs = performance.now() - analysisStarted;
  const afterMemory = process.memoryUsage();

  const report = buildPracticeReport(dataset, results);
  const outputDirectory = join(root, "reports");
  mkdirSync(outputDirectory, { recursive: true });
  writeFileSync(join(outputDirectory, "practice-results.json"), JSON.stringify(report, null, 2) + "\n");

  const sortedTimings = [...perChangeMs.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const runtime = {
    node: process.version,
    workbook: basename(workbookPath),
    loadMs: milliseconds(loadMs),
    analyzeMs: milliseconds(analysisMs),
    totalMs: milliseconds(performance.now() - started),
    heapUsedBeforeBytes: beforeMemory.heapUsed,
    heapUsedAfterLoadBytes: loadedMemory.heapUsed,
    heapUsedAfterAnalyzeBytes: afterMemory.heapUsed,
    rssAfterBytes: afterMemory.rss,
    telemetryUsedForRisk: false,
    perChangeMs: Object.fromEntries(sortedTimings),
  };
  writeFileSync(join(outputDirectory, "practice-runtime.json"), JSON.stringify(runtime, null, 2) + "\n");

  console.log("Workbook:", basename(workbookPath));
  console.log("Rows:", JSON.stringify(report.dataset));
  console.log("Changes:", report.summary.changes);
  console.log("Affected entries:", report.summary.affectedComponents);
  console.log("Risk totals:", JSON.stringify({
    high: report.summary.high,
    degraded: report.summary.degraded,
    uncertain: report.summary.uncertain,
  }));
  console.log("Max depth:", report.summary.maxHopCount);
  console.log("Unreachable changes:", JSON.stringify(report.summary.unreachableChangeIds));
  console.log("Components without consumers:", report.graph.componentsWithoutConsumers.length);
  console.log("Dependency cycles:", report.graph.cycles.length);
  console.log("Wrote reports/practice-results.json and reports/practice-runtime.json");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}