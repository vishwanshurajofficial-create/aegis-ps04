#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createUncertaintyFrontier,
  readParticipantWorkbook,
  renderUncertaintyFrontierMarkdown,
} from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
let workbookPath;
let changeId;

for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--change" || arg === "--workbook") {
    const value = args[index + 1];
    if (value === undefined) {
      console.error("missing value for " + arg);
      process.exit(2);
    }
    if (arg === "--change") changeId = value;
    else workbookPath = value;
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

if (workbookPath === undefined || changeId === undefined) {
  console.error("usage: npm run uncertainty:frontier -- <workbook.xlsx> --change <CHANGE_ID>");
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
  const analyzeStarted = performance.now();
  const report = createUncertaintyFrontier(dataset).analyzeChange(changeId);
  const analyzeMs = performance.now() - analyzeStarted;
  const afterMemory = process.memoryUsage();
  const totalMs = performance.now() - totalStarted;
  const outputDirectory = join(root, "reports", "uncertainty");
  mkdirSync(outputDirectory, { recursive: true });
  const stem = safeFilePart(changeId);
  writeFileSync(join(outputDirectory, stem + ".json"), JSON.stringify(report, null, 2) + "\n");
  writeFileSync(join(outputDirectory, stem + ".md"), renderUncertaintyFrontierMarkdown(report));
  writeFileSync(join(outputDirectory, stem + "-runtime.json"), JSON.stringify({
    node: process.version,
    workbook: basename(workbookPath),
    changeId,
    loadMs: milliseconds(loadMs),
    analyzeMs: milliseconds(analyzeMs),
    totalMs: milliseconds(totalMs),
    heapUsedBeforeBytes: beforeMemory.heapUsed,
    heapUsedAfterBytes: afterMemory.heapUsed,
    rssAfterBytes: afterMemory.rss,
    scenariosExecuted: report.summary.relevantFrontierCount,
  }, null, 2) + "\n");
  console.log("Workbook:", basename(workbookPath));
  console.log("Change:", changeId);
  console.log("Summary:", JSON.stringify(report.summary));
  console.log("Baseline affected:", report.baseline.summary.totalAffected);
  console.log("Wrote reports/uncertainty/" + stem + ".json, .md, and -runtime.json");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
