// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";
import type { ChangeImpactResult, DatasetStatus, Overview } from "./types.js";

vi.mock("./api.js", () => ({
  api: {
    health: vi.fn(),
    datasetStatus: vi.fn(),
    importWorkbook: vi.fn(),
    overview: vi.fn(),
    components: vi.fn(),
    component: vi.fn(),
    dependencies: vi.fn(),
    dependencyBetween: vi.fn(),
    changes: vi.fn(),
    analyze: vi.fn(),
    reconciliation: vi.fn(),
    reconciliationMarkdown: vi.fn(),
    frontier: vi.fn(),
    evaluateScenario: vi.fn(),
    generateProof: vi.fn(),
    benchmark: vi.fn(),
  },
  downloadFile: vi.fn(),
  ApiError: class ApiError extends Error {},
}));

import { api } from "./api.js";

const loadedStatus: DatasetStatus = {
  loaded: true,
  sourceName: "PS04_Before_It_Breaks.xlsx",
  counts: { components: 3, dependencies: 2, telemetry: 1, changes: 1, rules: 6 },
  validationPassed: true,
  rulesPresent: true,
  engineAvailable: true,
  errors: [],
};

const overview: Overview = {
  dataset: { components: 3, dependencies: 2, uniqueDirectedPairs: 2, telemetryObservations: 1, changes: 1, rules: 6 },
  reconciliation: { declaredAndObserved: 1, declaredNotObservedInSample: 1, observedNotDeclared: 0 },
  cycles: 0,
  uncertainDependencies: 1,
  riskTotalsAcrossChanges: { high: 1, degraded: 1, uncertain: 1 },
  changeSummaries: [
    {
      changeId: "CH001", componentId: "S001", changeType: "Unavailable", description: "Orders API goes dark", urgency: "Planned",
      totalAffected: 3, high: 1, degraded: 1, uncertain: 1, maxHopCount: 2,
    },
  ],
  sessionRuns: [],
};

const analysis: ChangeImpactResult = {
  changeId: "CH001",
  root: { componentId: "S001", risk: "High", hopCount: 0, componentIds: ["S001"], edgeIds: [] },
  impacts: [
    { componentId: "S002", risk: "High", hopCount: 1, componentIds: ["S001", "S002"], edgeIds: ["L001"], pathDependencies: [
      { edge_id: "L001", consumer_id: "S002", provider_id: "S001", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
    ] },
    { componentId: "S003", risk: "Degraded", hopCount: 2, componentIds: ["S001", "S002", "S003"], edgeIds: ["L001", "L002"], pathDependencies: [
      { edge_id: "L001", consumer_id: "S002", provider_id: "S001", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
      { edge_id: "L002", consumer_id: "S003", provider_id: "S002", contract_type: "Event", strength: "Soft", evidence: "Observed" },
    ] },
    { componentId: "S004", risk: "Uncertain", hopCount: 3, componentIds: ["S001", "S002", "S003", "S004"], edgeIds: ["L001", "L002", "L003"], pathDependencies: [
      { edge_id: "L003", consumer_id: "S004", provider_id: "S003", contract_type: null, strength: null, evidence: null },
    ] },
  ],
  summary: { totalAffected: 3, high: 1, degraded: 1, uncertain: 1, maxHopCount: 3 },
  semantics: { direction: "provider-to-consumer", pathRule: "weakest-edge", alternativePathRule: "strongest-path-wins", outagePrediction: false },
};

function mockLoadedApi(): void {
  vi.mocked(api.datasetStatus).mockResolvedValue(loadedStatus);
  vi.mocked(api.components).mockResolvedValue([
    { component_id: "S001", name: "Orders API", domain: "Commerce", type: "API", criticality: "Tier 1", version: null, owner: "Team A" },
    { component_id: "S002", name: "Checkout", domain: "Commerce", type: "Worker", criticality: "Tier 1", version: null, owner: "Team A" },
    { component_id: "S003", name: "Ledger", domain: "Billing", type: "Database", criticality: "Tier 0", version: null, owner: "Team B" },
  ]);
  vi.mocked(api.dependencies).mockResolvedValue([
    { edge_id: "L001", consumer_id: "S002", provider_id: "S001", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
    { edge_id: "L002", consumer_id: "S003", provider_id: "S002", contract_type: "Event", strength: "Soft", evidence: "Observed" },
  ]);
  vi.mocked(api.changes).mockResolvedValue([
    { change_id: "CH001", component_id: "S001", change_type: "Unavailable", description: "Orders API goes dark", urgency: "Planned" },
  ]);
  vi.mocked(api.overview).mockResolvedValue(overview);
  vi.mocked(api.analyze).mockResolvedValue(analysis);
}

beforeEach(() => {
  vi.clearAllMocks();
  window.location.hash = "";
  vi.mocked(api.overview).mockResolvedValue(overview);
});

afterEach(() => {
  cleanup();
});

describe("application shell and command center", () => {
  it("shows the dataset onboarding state when no workbook is loaded", async () => {
    vi.mocked(api.datasetStatus).mockResolvedValue({ ...loadedStatus, loaded: false, counts: null, validationPassed: false });
    vi.mocked(api.components).mockResolvedValue([]);
    vi.mocked(api.dependencies).mockResolvedValue([]);
    vi.mocked(api.changes).mockResolvedValue([]);
    render(<App />);
    expect(await screen.findByText(/Load the participant workbook to begin/)).toBeTruthy();
    expect(screen.getByText(/SIMULATED ENTERPRISE DATA/)).toBeTruthy();
  });

  it("renders all eight primary navigation sections", async () => {
    mockLoadedApi();
    render(<App />);
    const nav = within(screen.getByRole("navigation", { name: "Primary" }));
    for (const label of [
      "Command Center", "Architecture Explorer", "Change Simulator", "Intelligence Explorer",
      "Uncertainty Frontier", "Scenario Laboratory", "Change Proof Studio", "Benchmark Console",
    ]) {
      expect(await nav.findByRole("link", { name: new RegExp(label) })).toBeTruthy();
    }
  });

  it("renders computed metrics from the loaded dataset, with text labels beside risk colors", async () => {
    mockLoadedApi();
    render(<App />);
    expect(await screen.findByText("Ecosystem overview")).toBeTruthy();
    expect(screen.getAllByText("Components").length).toBeGreaterThan(0);
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1 \/ 1 \/ 1/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/High \/ Degraded \/ Uncertain/).length).toBeGreaterThan(0);
  });

  it("offers working quick actions that navigate to the real sections", async () => {
    mockLoadedApi();
    render(<App />);
    const action = await screen.findByRole("link", { name: "Run a change analysis" });
    expect(action.getAttribute("href")).toBe("#/simulator");
  });
});

describe("change simulator page", () => {
  it("renders the official analysis result with root separate from impacts", async () => {
    mockLoadedApi();
    window.location.hash = "#/simulator";
    render(<App />);
    const selector = await screen.findByLabelText("Select practice change");
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(selector, { target: { value: "CH001" } });
    await waitFor(() => expect(api.analyze).toHaveBeenCalledWith("CH001"));
    expect(await screen.findByText("Total affected")).toBeTruthy();
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    // Root shown separately with its own High badge; impacts list carries S002/S003/S004.
    expect(screen.getByText("Orders API goes dark")).toBeTruthy();
    expect(await screen.findByText("S002")).toBeTruthy();
    expect(screen.getByText("S003")).toBeTruthy();
    expect(screen.getAllByText("S004").length).toBeGreaterThan(0);
    expect(screen.getByText(/not real-world outage predictions/)).toBeTruthy();
  });
});

describe("benchmark console page", () => {
  it("validates unseen input before enabling execution", async () => {
    mockLoadedApi();
    window.location.hash = "#/benchmark";
    render(<App />);
    const unseenTab = await screen.findByRole("tab", { name: "Unseen input mode" });
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(unseenTab);
    expect(await screen.findByText(/UNSEEN INPUT — MODEL PREDICTION/)).toBeTruthy();
    const runButton = screen.getByRole("button", { name: "Run unseen prediction" });
    expect((runButton as HTMLButtonElement).disabled).toBe(true);
  });
});
