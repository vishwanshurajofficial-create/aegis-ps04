import type {
  BenchmarkResult,
  Change,
  ChangeImpactResult,
  ChangeProof,
  Component,
  ComponentDetail,
  CounterfactualResult,
  CounterfactualScenario,
  CustomChangeInput,
  DatasetStatus,
  Dependency,
  DependencyDetail,
  ImportResult,
  Overview,
  TelemetryReconciliationReport,
  UncertaintyFrontierResult,
} from "./types.js";

/** Shared typed API client with central error handling. */

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(path, init);
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text === "" ? null : JSON.parse(text);
  } catch {
    parsed = null;
  }
  if (!response.ok) {
    const error = (parsed as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(response.status, error?.code ?? "INVALID_RECORD", error?.message ?? "Request failed (" + response.status + ")");
  }
  return parsed as T;
}

async function requestText(path: string): Promise<string> {
  const response = await fetch(path);
  if (!response.ok) throw new ApiError(response.status, "INVALID_RECORD", "Request failed (" + response.status + ")");
  return response.text();
}

export const api = {
  health: () => request<{ status: string; datasetLoaded: boolean }>("GET", "/api/health"),
  datasetStatus: () => request<DatasetStatus>("GET", "/api/dataset/status"),
  importWorkbook: (file: File) =>
    fetch("/api/dataset/import", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: file })
      .then(async (response) => {
        const parsed = (await response.json()) as ImportResult;
        if (!response.ok) {
          const first = parsed.errors[0];
          throw new ApiError(response.status, first?.code ?? "INVALID_RECORD", first?.message ?? "Import failed");
        }
        return parsed;
      }),
  overview: () => request<Overview>("GET", "/api/overview"),
  components: () => request<Component[]>("GET", "/api/components"),
  component: (componentId: string) => request<ComponentDetail>("GET", "/api/components/" + encodeURIComponent(componentId)),
  dependencies: () => request<Dependency[]>("GET", "/api/dependencies"),
  dependencyBetween: (consumerId: string, providerId: string) =>
    request<DependencyDetail>("GET", "/api/dependencies/" + encodeURIComponent(consumerId) + "/" + encodeURIComponent(providerId)),
  changes: () => request<Change[]>("GET", "/api/changes"),
  analyze: (changeId: string) => request<ChangeImpactResult>("POST", "/api/changes/" + encodeURIComponent(changeId) + "/analyze", { changeId }),
  reconciliation: () => request<TelemetryReconciliationReport>("GET", "/api/intelligence/reconciliation"),
  reconciliationMarkdown: () => requestText("/api/intelligence/reconciliation.md"),
  frontier: (changeId: string) => request<UncertaintyFrontierResult>("GET", "/api/intelligence/frontier/" + encodeURIComponent(changeId)),
  evaluateScenario: (changeId: string, scenario: CounterfactualScenario) =>
    request<CounterfactualResult>("POST", "/api/scenarios/evaluate", { changeId, scenario }),
  generateProof: (changeId: string, scenario?: CounterfactualScenario) =>
    request<{ proof: ChangeProof; markdown: string }>("POST", "/api/proofs/generate", scenario === undefined ? { changeId } : { changeId, scenario }),
  benchmark: (body: { mode: "PRACTICE" | "UNSEEN"; changeId?: string; customChange?: CustomChangeInput }) =>
    request<BenchmarkResult>("POST", "/api/benchmark/execute", body),
};

export function downloadFile(name: string, content: string, type: string): void {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}
