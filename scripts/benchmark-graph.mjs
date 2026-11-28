#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  STRESS_PROFILES,
  applyScenarioOverlay,
  compareImpactResults,
  createCounterfactualEngine,
  createImpactEngine,
  generateSyntheticGraph,
  sha256,
  validateDataset,
} from "../dist/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
let selected = "all";
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === "--profile") {
    const value = args[index + 1];
    if (value === undefined) {
      console.error("missing value for --profile");
      process.exit(2);
    }
    selected = value;
    index += 1;
  } else if (arg === "--help" || arg === "-h") {
    console.log("usage: npm run benchmark:graph -- [--profile all|participant|small|medium|large]");
    process.exit(0);
  } else {
    console.error("unknown option: " + arg);
    process.exit(2);
  }
}

const profiles = selected === "all"
  ? STRESS_PROFILES
  : STRESS_PROFILES.filter((profile) => selected.split(",").includes(profile.id));
if (profiles.length === 0) {
  console.error("unknown profile: " + selected);
  process.exit(2);
}

function milliseconds(started) {
  return Math.round((performance.now() - started) * 1000) / 1000;
}

function measure(run) {
  const started = performance.now();
  const value = run();
  return { value, ms: milliseconds(started) };
}

function countImpacts(result) {
  return result.impacts.filter((impact) => impact.componentId !== result.root.componentId);
}

function benchmark(profile) {
  const generateStarted = performance.now();
  const graph = generateSyntheticGraph(profile);
  const generateMs = milliseconds(generateStarted);
  const validateStarted = performance.now();
  const dataset = validateDataset(graph.dataset);
  const validateMs = milliseconds(validateStarted);
  const memoryBefore = process.memoryUsage();

  const engineBuild = measure(() => createImpactEngine(dataset));
  const engine = engineBuild.value;
  const baselineFirst = measure(() => engine.analyzeChange("CH001"));
  const baselineSecond = measure(() => engine.analyzeChange("CH001"));
  const deterministic = sha256(baselineFirst.value) === sha256(baselineSecond.value);

  const scenario = {
    scenarioId: "STRESS-SCENARIO",
    title: "Synthetic stress scenario",
    description: "Deterministic override and exclusion used only for benchmark measurements.",
    operations: [
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L000001", assumptionReason: "Stress override", overrides: { strength: "Hard" } },
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L000002", assumptionReason: "Stress override", overrides: { contractType: "Event" } },
      { type: "EXCLUDE_DEPENDENCY", edgeId: "L000003", assumptionReason: "Stress exclusion" },
    ],
  };
  const overlayBuild = measure(() => applyScenarioOverlay(dataset, scenario));
  const counterfactual = measure(() => createCounterfactualEngine(dataset).evaluate("CH001", scenario));
  const diff = measure(() => compareImpactResults(baselineFirst.value, counterfactual.value.counterfactual));
  const scenarioDeltaMatches = sha256(diff.value) === sha256(counterfactual.value.delta);
  const multiChange = measure(() => dataset.changes.map((change) => engine.analyzeChange(change.change_id)));
  const memoryAfter = process.memoryUsage();
  const affected = countImpacts(baselineFirst.value);

  return {
    profile: profile.id,
    input: {
      components: graph.dataset.components.length,
      dependencies: graph.dataset.dependencies.length,
      changes: graph.dataset.changes.length,
      seed: profile.seed,
    },
    shape: graph.shape,
    correctness: {
      deterministic,
      scenarioDeltaMatches,
      cycleTerminated: true,
      multiChangeCount: multiChange.value.length,
    },
    baseline: {
      affectedComponents: affected.length,
      high: affected.filter((impact) => impact.risk === "High").length,
      degraded: affected.filter((impact) => impact.risk === "Degraded").length,
      uncertain: affected.filter((impact) => impact.risk === "Uncertain").length,
      maxHopCount: Math.max(...affected.map((impact) => impact.hopCount), 0),
    },
    timingsMs: {
      generate: generateMs,
      validate: validateMs,
      engineBuild: engineBuild.ms,
      baselineFirst: baselineFirst.ms,
      baselineSecond: baselineSecond.ms,
      overlayBuild: overlayBuild.ms,
      counterfactual: counterfactual.ms,
      diff: diff.ms,
      allChanges: multiChange.ms,
    },
    memory: {
      heapUsedBeforeBytes: memoryBefore.heapUsed,
      heapUsedAfterBytes: memoryAfter.heapUsed,
      heapDeltaBytes: memoryAfter.heapUsed - memoryBefore.heapUsed,
      rssAfterBytes: memoryAfter.rss,
    },
  };
}

try {
  const results = profiles.map(benchmark);
  const payload = {
    schemaVersion: "1.0",
    benchmark: "deterministic-synthetic-graph",
    node: process.version,
    platform: process.platform + " " + process.arch,
    profiles: results,
    limitations: [
      "Synthetic shapes are not the PS-04 workbook and do not reproduce its topology, records, or answers.",
      "Timings depend on the host, Node version, and JIT warm-up; compare profiles within one run, not across machines.",
      "Memory numbers are process snapshots and include fixture generation and validation.",
    ],
  };
  const outputDirectory = join(root, "reports", "stress");
  mkdirSync(outputDirectory, { recursive: true });
  const outputPath = join(outputDirectory, "graph-benchmark-runtime.json");
  writeFileSync(outputPath, JSON.stringify(payload, null, 2) + "\n");
  for (const result of results) {
    console.log([
      result.profile,
      result.input.components + "/" + result.input.dependencies,
      "baseline=" + result.timingsMs.baselineFirst + "ms",
      "cf=" + result.timingsMs.counterfactual + "ms",
      "heapDelta=" + Math.round(result.memory.heapDeltaBytes / 1024 / 1024) + "MiB",
      "deterministic=" + result.correctness.deterministic,
      "deltaMatches=" + result.correctness.scenarioDeltaMatches,
    ].join(" | "));
    if (!result.correctness.deterministic || !result.correctness.scenarioDeltaMatches) {
      throw new Error("stress correctness check failed for " + result.profile);
    }
  }
  console.log("Wrote reports/stress/graph-benchmark-runtime.json");
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
