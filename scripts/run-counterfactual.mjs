#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createCounterfactualEngine,
  readParticipantWorkbook,
  renderCounterfactualMarkdown,
} from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
let workbookPath;
let changeId;
let scenarioPath;

for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--change" || arg === "--workbook" || arg === "--scenario") {
    const value = args[index + 1];
    if (value === undefined) {
      console.error("missing value for " + arg);
      process.exit(2);
    }
    if (arg === "--change") changeId = value;
    else if (arg === "--workbook") workbookPath = value;
    else scenarioPath = value;
    index += 1;
  } else if (arg.startsWith("--")) {
    console.error("unknown option: " + arg);
    process.exit(2);
  } else if (workbookPath === undefined) {
    workbookPath = arg;
  } else {
    console.error("unexpected argument: " + arg);
    process.exit(2);
  }
}

if (workbookPath === undefined || changeId === undefined || scenarioPath === undefined) {
  console.error("usage: npm run counterfactual -- <workbook.xlsx> --change <CHANGE_ID> --scenario <scenario.json>");
  process.exit(2);
}

function milliseconds(value) {
  return Math.round(value * 1000) / 1000;
}

function safeFilePart(value) {
  return value.replace(/[^A-Za-z0-9._-]/g, "_") || "report";
}

try {
  const totalStarted = performance.now();
  const beforeMemory = process.memoryUsage();
  const loadStarted = performance.now();
  const dataset = readParticipantWorkbook(workbookPath);
  const loadMs = performance.now() - loadStarted;
  const scenario = JSON.parse(readFileSync(scenarioPath, "utf8"));
  const evaluateStarted = performance.now();
  const report = createCounterfactualEngine(dataset).evaluate(changeId, scenario);
  const evaluateMs = performance.now() - evaluateStarted;
  const afterMemory = process.memoryUsage();
  const totalMs = performance.now() - totalStarted;
  const outputDirectory = join(root, "reports", "counterfactual");
  mkdirSync(outputDirectory, { recursive: true });
  const stem = safeFilePart(report.scenarioId);
  writeFileSync(join(outputDirectory, stem + ".json"), JSON.stringify(report, null, 2) + "\n");
  writeFileSync(join(outputDirectory, stem + ".md"), renderCounterfactualMarkdown(report));
  writeFileSync(join(outputDirectory, stem + "-runtime.json"), JSON.stringify({
    node: process.version,
    workbook: basename(workbookPath),
    scenarioId: report.scenarioId,
    changeId,
    loadMs: milliseconds(loadMs),
    evaluateMs: milliseconds(evaluateMs),
    totalMs: milliseconds(totalMs),
    heapUsedBeforeBytes: beforeMemory.heapUsed,
    heapUsedAfterBytes: afterMemory.heapUsed,
    rssAfterBytes: afterMemory.rss,
  }, null, 2) + "\n");
  console.log("Classification:", report.classification);
  console.log("Scenario:", report.scenarioId);
  console.log("Change:", changeId);
  console.log("Delta:", JSON.stringify(report.delta.counts));
  console.log("Affected:", report.baseline.summary.totalAffected, "->", report.counterfactual.summary.totalAffected);
  console.log("Wrote reports/counterfactual/" + stem + ".json, .md, and -runtime.json");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
