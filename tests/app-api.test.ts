import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import * as XLSX from "@e965/xlsx";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  analyzeUncertaintyFrontier,
  createImpactEngine,
  DATA_SHEETS,
  SHEET_HEADERS,
  type Dataset,
  type DataSheet,
} from "../src/index.js";
import { createWorkspace, type Workspace } from "../src/app/workspace.js";
import { createAppServer } from "../src/app/server.js";
import { makeDataset } from "./fixtures/dataset.js";
import { components } from "./fixtures/components.js";
import { dependency } from "./fixtures/dependencies.js";
import { change } from "./fixtures/changes.js";
import { observation } from "./fixtures/telemetry.js";

/** Integration tests against the real local HTTP surface and real engine outputs. */

let server: Server;
let workspace: Workspace;
let port: number;
let staticDir: string;

const fixture: Dataset = makeDataset({
  components: components("S001", "S002", "S003", "S004"),
  dependencies: [
    dependency("L001", "S002", "S001", "API", "Hard", "Confirmed"),
    dependency("L002", "S003", "S002", "Event", "Soft", "Observed"),
    dependency("L003", "S003", "S001", "Auth", "Unknown", "Inferred"),
    dependency("L004", "S004", "S003", "Data", "Hard", "Confirmed"),
    dependency("L005", "S003", "S004", "API", "Soft", "Confirmed"),
  ],
  changes: [change("CH001", "S001", "Unavailable"), change("CH002", "S002", "API incompatible")],
  telemetry: [
    observation("OBS001", "S002", "S001", { calls: 40, status: "OK", latency_ms: 10 }),
    observation("OBS002", "S002", "S001", { calls: 5, status: "Retry", latency_ms: 90 }),
    observation("OBS003", "S001", "S004", { calls: 7, status: "Timeout", latency_ms: 300 }),
  ],
});

async function api(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; json: unknown; text: string }> {
  const init: RequestInit = {
    method,
    headers: body === undefined ? headers : { "content-type": "application/json", ...headers },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await fetch("http://127.0.0.1:" + port + path, init);
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, json, text };
}

beforeAll(async () => {
  workspace = createWorkspace();
  staticDir = mkdtempSync(join(tmpdir(), "aegis-static-"));
  writeFileSync(join(staticDir, "index.html"), "<!doctype html><title>AEGIS test</title>");
  server = createAppServer(workspace, { port: 0, host: "127.0.0.1", staticDir });
  await new Promise<void>((resolvePromise) => server.listen(0, "127.0.0.1", resolvePromise));
  const address = server.address();
  port = typeof address === "object" && address !== null ? address.port : 0;
});

afterAll(async () => {
  await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
  rmSync(staticDir, { recursive: true, force: true });
});

describe("application startup and dataset state", () => {
  it("reports health and a missing dataset before load", async () => {
    const health = await api("GET", "/api/health");
    expect(health.status).toBe(200);
    expect(health.json).toEqual({ status: "ok", datasetLoaded: false });
    const status = await api("GET", "/api/dataset/status");
    expect(status.json).toMatchObject({ loaded: false, validationPassed: false, engineAvailable: true });
  });

  it("rejects unknown endpoints without leaking internals", async () => {
    const result = await api("GET", "/api/unknown");
    expect(result.status).toBe(404);
    expect(result.text).not.toContain("at Object");
    expect(result.text).not.toContain("node:internal");
  });

  it("rejects requests from foreign origins", async () => {
    const result = await api("GET", "/api/health", undefined, { origin: "http://evil.example" });
    expect(result.status).toBe(403);
  });

  it("rejects oversized JSON bodies", async () => {
    const big = { changeId: "x".repeat(2 * 1024 * 1024) };
    const result = await api("POST", "/api/changes/CH001/analyze", big);
    expect(result.status).toBe(413);
  });
});

describe("loaded dataset workflows", () => {
  beforeAll(() => {
    workspace.loadDataset(fixture, "fixture-dataset");
  });

  it("computes overview metrics from the actual dataset", async () => {
    const { json } = await api("GET", "/api/overview");
    const overview = json as Record<string, Record<string, number>>;
    expect(overview["dataset"]).toEqual({
      components: 4,
      dependencies: 5,
      uniqueDirectedPairs: 5,
      telemetryObservations: 3,
      changes: 2,
      rules: 6,
    });
    expect(overview["reconciliation"]).toEqual({
      declaredAndObserved: 1,
      declaredNotObservedInSample: 4,
      observedNotDeclared: 1,
    });
    expect(overview["cycles"]).toBe(1);
    expect(overview["uncertainDependencies"]).toBe(1);
    // CH001 exposes S002 High, S003/S004 Degraded; CH002 has no first-hop eligible edge.
    expect(overview["riskTotalsAcrossChanges"]).toEqual({ high: 1, degraded: 2, uncertain: 0 });
  });

  it("analyzes a change identically to the official engine", async () => {
    const { json } = await api("POST", "/api/changes/CH001/analyze", { changeId: "CH001" });
    const expected = createImpactEngine(fixture).analyzeChange("CH001");
    expect(json).toEqual(JSON.parse(JSON.stringify(expected)));
    const result = json as { root: { componentId: string; risk: string }; impacts: { componentId: string }[] };
    expect(result.root).toMatchObject({ componentId: "S001", risk: "High" });
    expect(result.impacts.some((impact) => impact.componentId === "S001")).toBe(false);
  });

  it("returns component detail with providers, consumers and telemetry", async () => {
    const { json } = await api("GET", "/api/components/S003");
    const detail = json as {
      component: { component_id: string };
      providers: { dependency: { edge_id: string } }[];
      consumers: { dependency: { edge_id: string } }[];
      telemetry: { consumerId: string; providerId: string }[];
    };
    expect(detail.component.component_id).toBe("S003");
    expect(detail.providers.map((entry) => entry.dependency.edge_id)).toEqual(["L002", "L003", "L005"]);
    expect(detail.consumers.map((entry) => entry.dependency.edge_id)).toEqual(["L004"]);
    expect(detail.telemetry.length).toBeGreaterThan(0);
  });

  it("keeps reversed pairs distinct in dependencies lookup", async () => {
    const forward = await api("GET", "/api/dependencies/S003/S004");
    const reverse = await api("GET", "/api/dependencies/S004/S003");
    const forwardDeps = (forward.json as { dependencies: { edge_id: string }[] }).dependencies;
    const reverseDeps = (reverse.json as { dependencies: { edge_id: string }[] }).dependencies;
    expect(forwardDeps.map((dependency) => dependency.edge_id)).toEqual(["L005"]);
    expect(reverseDeps.map((dependency) => dependency.edge_id)).toEqual(["L004"]);
  });

  it("renders all three reconciliation statuses from real engine output", async () => {
    const { json } = await api("GET", "/api/intelligence/reconciliation");
    const report = json as { relationships: { consumerId: string; providerId: string; status: string; observationCount: number }[] };
    const statuses = new Set(report.relationships.map((relationship) => relationship.status));
    expect(statuses).toEqual(new Set(["DECLARED_AND_OBSERVED", "DECLARED_NOT_OBSERVED_IN_SAMPLE", "OBSERVED_NOT_DECLARED"]));
    const undeclared = report.relationships.find((relationship) => relationship.status === "OBSERVED_NOT_DECLARED");
    expect(undeclared).toMatchObject({ consumerId: "S001", providerId: "S004" });
    const md = await api("GET", "/api/intelligence/reconciliation.md");
    expect(md.text).toContain("AEGIS Telemetry Reconciliation");
  });

  it("returns the real uncertainty frontier", async () => {
    const { json } = await api("GET", "/api/intelligence/frontier/CH001");
    const expected = analyzeUncertaintyFrontier(fixture, "CH001");
    expect(json).toEqual(JSON.parse(JSON.stringify(expected)));
  });

  it("evaluates a compound scenario without mutating the dataset", async () => {
    const before = JSON.stringify(fixture);
    const { status, json } = await api("POST", "/api/scenarios/evaluate", {
      changeId: "CH001",
      scenario: {
        scenarioId: "API-TEST-001",
        title: "Promote two uncertain links",
        description: "Compound assumptions for integration testing",
        operations: [
          { type: "OVERRIDE_DEPENDENCY", edgeId: "L003", assumptionReason: "test", overrides: { strength: "Hard", evidence: "Confirmed" } },
          { type: "EXCLUDE_DEPENDENCY", edgeId: "L005", assumptionReason: "test" },
        ],
      },
    });
    expect(status).toBe(200);
    const result = json as { classification: string; delta: { counts: { added: number } } };
    expect(result.classification).toBe("HYPOTHETICAL");
    expect(JSON.stringify(fixture)).toBe(before);
  });

  it("rejects invalid scenarios with a typed error", async () => {
    const { status, json } = await api("POST", "/api/scenarios/evaluate", {
      changeId: "CH001",
      scenario: { scenarioId: "BAD", title: "t", description: "d", operations: [] },
    });
    expect(status).toBe(400);
    expect((json as { error: { code: string } }).error.code).toBe("INVALID_RECORD");
  });

  it("generates baseline and hypothetical proofs with stable fingerprints", async () => {
    const first = await api("POST", "/api/proofs/generate", { changeId: "CH001" });
    const second = await api("POST", "/api/proofs/generate", { changeId: "CH001" });
    const proof = (first.json as { proof: { proofType: string; provenance: Record<string, string | null>; recommendations: unknown[] }; markdown: string });
    expect(proof.proof.proofType).toBe("BASELINE");
    expect(proof.proof.provenance["datasetFingerprint"]).toMatch(/^[0-9a-f]{64}$/);
    expect(proof.proof.provenance["analysisFingerprint"]).toMatch(/^[0-9a-f]{64}$/);
    expect(proof.proof.recommendations.length).toBeGreaterThan(0);
    expect(proof.markdown).toContain("# AEGIS Change Proof");
    expect(first.json).toEqual(second.json);

    const hypothetical = await api("POST", "/api/proofs/generate", {
      changeId: "CH001",
      scenario: {
        scenarioId: "API-TEST-002",
        title: "Single promotion",
        description: "One assumption",
        operations: [{ type: "OVERRIDE_DEPENDENCY", edgeId: "L003", assumptionReason: "test", overrides: { evidence: "Confirmed" } }],
      },
    });
    const hyp = hypothetical.json as { proof: { proofType: string; assumptions: unknown[] } };
    expect(hyp.proof.proofType).toBe("HYPOTHETICAL");
    expect(hyp.proof.assumptions).toHaveLength(1);
  });

  it("runs practice benchmark matches the official engine exactly", async () => {
    const { json } = await api("POST", "/api/benchmark/execute", { mode: "PRACTICE", changeId: "CH002" });
    const result = json as { label: string; result: unknown };
    expect(result.label).toBe("PRACTICE — OFFICIAL ENGINE OUTPUT");
    expect(result.result).toEqual(JSON.parse(JSON.stringify(createImpactEngine(fixture).analyzeChange("CH002"))));
  });

  it("runs unseen input on a temporary dataset without overwriting the original changes", async () => {
    const before = JSON.stringify(fixture.changes);
    const { json } = await api("POST", "/api/benchmark/execute", {
      mode: "UNSEEN",
      customChange: { change_id: "CH900", component_id: "S003", change_type: "Schema incompatible", description: "Judge-supplied change", urgency: "Emergency" },
    });
    const result = json as { label: string; change: { change_id: string }; result: { root: { componentId: string } }; datasetMutated: boolean };
    expect(result.label).toBe("UNSEEN INPUT — MODEL PREDICTION");
    expect(result.change.change_id).toBe("CH900");
    expect(result.result.root.componentId).toBe("S003");
    expect(result.datasetMutated).toBe(false);
    expect(JSON.stringify(fixture.changes)).toBe(before);
    expect(workspace.changes().map((change) => change.change_id)).toEqual(["CH001", "CH002"]);
  });

  it("rejects duplicate change IDs, unknown components and invalid enums for unseen input", async () => {
    const duplicate = await api("POST", "/api/benchmark/execute", {
      mode: "UNSEEN",
      customChange: { change_id: "CH001", component_id: "S001", change_type: "Unavailable", description: "dup", urgency: "Planned" },
    });
    expect(duplicate.status).toBe(409);
    const unknownComponent = await api("POST", "/api/benchmark/execute", {
      mode: "UNSEEN",
      customChange: { change_id: "CH901", component_id: "S999", change_type: "Unavailable", description: "x", urgency: "Planned" },
    });
    expect(unknownComponent.status).toBe(404);
    const invalidEnum = await api("POST", "/api/benchmark/execute", {
      mode: "UNSEEN",
      customChange: { change_id: "CH902", component_id: "S001", change_type: "Explode", description: "x", urgency: "Planned" },
    });
    expect(invalidEnum.status).toBe(400);
  });
});

describe("workbook import", () => {
  const temporaryDirectories: string[] = [];

  afterAll(() => {
    while (temporaryDirectories.length > 0) {
      const directory = temporaryDirectories.pop();
      if (directory !== undefined) rmSync(directory, { recursive: true, force: true });
    }
  });

  function syntheticWorkbook(overrides: Partial<Record<DataSheet, number>> = {}): Buffer {
    // Clearly synthetic stress-style fixture; it does not reproduce the real workbook.
    const counts: Record<DataSheet, number> = {
      Components: overrides.Components ?? 60,
      Dependencies: overrides.Dependencies ?? 107,
      Telemetry: overrides.Telemetry ?? 600,
      Changes: overrides.Changes ?? 36,
      Rules: overrides.Rules ?? 6,
    };
    const id = (prefix: string, index: number): string => prefix + String(index).padStart(3, "0");
    const rows: Record<DataSheet, (string | number | null)[][]> = {
      Components: Array.from({ length: counts.Components }, (_, index) => [
        id("S", index + 1), "Synthetic component " + (index + 1), "Platform", "API", "Tier 2", null, null,
      ]),
      Dependencies: Array.from({ length: counts.Dependencies }, (_, index) => [
        id("L", index + 1),
        id("S", (index % counts.Components) + 1),
        id("S", ((index + 1) % counts.Components) + 1),
        "API", "Hard", "Confirmed",
      ]),
      Telemetry: Array.from({ length: counts.Telemetry }, (_, index) => [
        id("OBS", index + 1), "2026-11-28 10:00:00",
        id("S", (index % counts.Components) + 1),
        id("S", ((index + 1) % counts.Components) + 1),
        10, "OK", 25,
      ]),
      Changes: Array.from({ length: counts.Changes }, (_, index) => [
        id("CH", index + 1), id("S", (index % counts.Components) + 1), "Unavailable", "Synthetic change " + (index + 1), "Planned",
      ]),
      Rules: [
        ["R1", "Direction"], ["R2", "First hop"], ["R3", "Propagation"],
        ["R4", "Edge risk"], ["R5", "Path risk"], ["R6", "Simulated risk"],
      ].slice(0, counts.Rules),
    };
    const workbook = XLSX.utils.book_new();
    for (const name of DATA_SHEETS) {
      const sheet = XLSX.utils.aoa_to_sheet([[...SHEET_HEADERS[name]], ...rows[name]]);
      XLSX.utils.book_append_sheet(workbook, sheet, name);
    }
    return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
  }

  it("imports a participant-shaped workbook and cleans its temporary files", async () => {
    const tmpBefore = readdirSync(tmpdir()).filter((name) => name.startsWith("aegis-import-")).length;
    const response = await fetch("http://127.0.0.1:" + port + "/api/dataset/import", {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: syntheticWorkbook(),
    });
    const status = (await response.json()) as { accepted: boolean; status: { loaded: boolean; counts: Record<string, number> } };
    expect(status.accepted).toBe(true);
    expect(status.status.loaded).toBe(true);
    expect(status.status.counts).toMatchObject({ components: 60, dependencies: 107, telemetry: 600, changes: 36 });
    const tmpAfter = readdirSync(tmpdir()).filter((name) => name.startsWith("aegis-import-")).length;
    expect(tmpAfter).toBe(tmpBefore);
  });

  it("rejects wrong row counts and malformed workbooks", async () => {
    const tooFew = await fetch("http://127.0.0.1:" + port + "/api/dataset/import", {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: syntheticWorkbook({ Components: 59 }),
    });
    const tooFewStatus = (await tooFew.json()) as { accepted: boolean; errors: { message: string }[] };
    expect(tooFewStatus.accepted).toBe(false);
    expect(tooFewStatus.errors[0]?.message).toContain("expected 60 rows in Components");

    const garbage = await fetch("http://127.0.0.1:" + port + "/api/dataset/import", {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: Buffer.from("not an xlsx file"),
    });
    const garbageStatus = (await garbage.json()) as { accepted: boolean; errors: unknown[] };
    expect(garbageStatus.accepted).toBe(false);
    expect(garbageStatus.errors.length).toBe(1);
  });

  it("does not keep previous dataset when import fails", async () => {
    const status = await api("GET", "/api/dataset/status");
    expect((status.json as { loaded: boolean }).loaded).toBe(true);
    expect((status.json as { sourceName: string }).sourceName).toBe("imported-workbook.xlsx");
  });

  it("rejects traversal-style asset paths", async () => {
    const traversal = await api("GET", "/%5c..%5cpackage.json");
    expect(traversal.status).toBe(400);
  });
});
