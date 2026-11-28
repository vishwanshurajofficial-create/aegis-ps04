#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createChangeProof,
  readParticipantWorkbook,
  renderChangeProofMarkdown,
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
    if (arg === "--change") {
      if (changeId !== undefined) throw new Error("duplicate --change");
      changeId = value;
    } else if (arg === "--workbook") {
      if (workbookPath !== undefined) throw new Error("duplicate workbook path");
      workbookPath = value;
    } else {
      if (scenarioPath !== undefined) throw new Error("duplicate --scenario");
      scenarioPath = value;
    }
    index += 1;
  } else if (arg === "--help" || arg === "-h") {
    console.log("usage: npm run change-proof -- [<workbook.xlsx>] --change <CHANGE_ID> [--scenario <scenario.json>]");
    process.exit(0);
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

function defaultWorkbook() {
  const candidates = [
    process.env.PS04_WORKBOOK,
    join(root, "PS04_Before_It_Breaks.xlsx"),
    join(homedir(), "Downloads", "INNOVEDAM_2026_Participant_Pack", "PS04_Before_It_Breaks.xlsx"),
  ];
  return candidates.find((candidate) => candidate !== undefined && existsSync(candidate));
}

if (changeId === undefined) {
  console.error("usage: npm run change-proof -- [<workbook.xlsx>] --change <CHANGE_ID> [--scenario <scenario.json>]");
  process.exit(2);
}
workbookPath ??= defaultWorkbook();
if (workbookPath === undefined) {
  console.error("workbook not found; pass it as the first argument or set PS04_WORKBOOK");
  process.exit(2);
}

function milliseconds(value) {
  return Math.round(value * 1000) / 1000;
}

function safeFilePart(value) {
  if (value.includes("..") || /[\/\\\u0000]/.test(value)) {
    throw new Error("unsafe report name: " + value);
  }
  const cleaned = value.replace(/[^A-Za-z0-9._-]/g, "_");
  if (cleaned.length === 0 || cleaned === ".") throw new Error("unsafe report name: " + value);
  return cleaned;
}

try {
  const totalStarted = performance.now();
  const beforeMemory = process.memoryUsage();
  const loadStarted = performance.now();
  const dataset = readParticipantWorkbook(workbookPath);
  const loadMs = performance.now() - loadStarted;
  const scenario = scenarioPath === undefined
    ? undefined
    : JSON.parse(readFileSync(scenarioPath, "utf8"));
  const proofStarted = performance.now();
  const proof = createChangeProof(dataset, changeId, scenario === undefined ? {} : { scenario });
  const proofMs = performance.now() - proofStarted;
  const afterMemory = process.memoryUsage();
  const totalMs = performance.now() - totalStarted;
  const outputDirectory = join(root, "reports", "change-proofs");
  mkdirSync(outputDirectory, { recursive: true });
  const stem = safeFilePart(changeId) + "-" + (scenario === undefined ? "baseline" : safeFilePart(String(scenario.scenarioId ?? "scenario")));
  writeFileSync(join(outputDirectory, stem + ".json"), JSON.stringify(proof, null, 2) + "\n");
  writeFileSync(join(outputDirectory, stem + ".md"), renderChangeProofMarkdown(proof));
  writeFileSync(join(outputDirectory, stem + "-runtime.json"), JSON.stringify({
    node: process.version,
    workbook: basename(workbookPath),
    changeId,
    proofType: proof.proofType,
    scenarioId: scenario?.scenarioId ?? null,
    loadMs: milliseconds(loadMs),
    proofMs: milliseconds(proofMs),
    totalMs: milliseconds(totalMs),
    heapUsedBeforeBytes: beforeMemory.heapUsed,
    heapUsedAfterBytes: afterMemory.heapUsed,
    rssAfterBytes: afterMemory.rss,
  }, null, 2) + "\n");
  console.log("Proof type:", proof.proofType);
  console.log("Change:", changeId);
  console.log("Baseline affected:", proof.baseline.impacts.filter((impact) => impact.componentId !== proof.baseline.root.componentId).length);
  if (proof.counterfactual !== null) {
    console.log("Counterfactual affected:", proof.counterfactual.impacts.filter((impact) => impact.componentId !== proof.counterfactual.root.componentId).length);
  }
  console.log("Fingerprints:", JSON.stringify(proof.provenance));
  console.log("Wrote reports/change-proofs/" + stem + ".json, .md, and -runtime.json");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
