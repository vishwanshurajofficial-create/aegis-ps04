import { useState, type ReactNode } from "react";
import { api, downloadFile } from "../api.js";
import { useWorkspace } from "../data.js";
import { ImpactSummary } from "../components/ImpactSummary.js";
import { RiskBadge, Tag } from "../components/badges.js";
import { DataTable, type Column } from "../components/DataTable.js";
import { ErrorState, EmptyState, LoadingState } from "../components/states.js";
import type { BenchmarkResult, CustomChangeInput, ImpactEntry } from "../types.js";

const CHANGE_TYPES = ["Unavailable", "API incompatible", "Event incompatible", "Auth incompatible", "Schema incompatible", "Data incompatible"] as const;

export function BenchmarkConsole(): ReactNode {
  const workspace = useWorkspace();
  const [mode, setMode] = useState<"PRACTICE" | "UNSEEN">("PRACTICE");
  const [practiceId, setPracticeId] = useState("");
  const [runs, setRuns] = useState<readonly BenchmarkResult[]>([]);
  const [active, setActive] = useState<BenchmarkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");

  const [custom, setCustom] = useState<CustomChangeInput>({
    change_id: "",
    component_id: "",
    change_type: "Unavailable",
    description: "",
    urgency: "Planned",
  });
  const [jsonPaste, setJsonPaste] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);

  function run(body: { mode: "PRACTICE" | "UNSEEN"; changeId?: string; customChange?: CustomChangeInput }): void {
    setRunning(true);
    setError(null);
    void api.benchmark(body)
      .then((result) => {
        setActive(result);
        setRuns((current) => [result, ...current.filter((run) => run.change.change_id !== result.change.change_id)].slice(0, 8));
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Benchmark run failed"))
      .finally(() => setRunning(false));
  }

  function loadJson(): void {
    try {
      const parsed = JSON.parse(jsonPaste) as CustomChangeInput;
      if (typeof parsed.change_id !== "string" || typeof parsed.component_id !== "string") throw new Error("shape");
      setJsonError(null);
      setCustom(parsed);
    } catch {
      setJsonError("That JSON does not match the Changes schema (change_id, component_id, change_type, description, urgency).");
    }
  }

  const columns: readonly Column<ImpactEntry>[] = [
    { key: "id", label: "Component", render: (entry) => <span className="mono">{entry.componentId}</span>, sortValue: (entry) => entry.componentId },
    { key: "risk", label: "Predicted risk", render: (entry) => <RiskBadge risk={entry.risk} />, sortValue: (entry) => ({ Uncertain: 1, Degraded: 2, High: 3 }[entry.risk]) },
    { key: "hops", label: "Hops", render: (entry) => <span className="mono">{entry.hopCount}</span>, sortValue: (entry) => entry.hopCount },
    { key: "path", label: "Path", render: (entry) => <span className="mono">{entry.componentIds.join(" → ")}</span> },
    { key: "edges", label: "Edge IDs", render: (entry) => <span className="mono">{entry.edgeIds.join(", ") || "—"}</span> },
  ];

  const runA = runs.find((run) => run.change.change_id === compareA) ?? null;
  const runB = runs.find((run) => run.change.change_id === compareB) ?? null;

  return (
    <div className="stack">
      <div className="panel">
        <h2>Benchmark Console</h2>
        <p className="hint">
          Practice mode runs the 36 public Changes records through the official engine. Unseen mode accepts a
          judge-supplied change and analyzes it on a temporary immutable dataset — the original records are never overwritten.
        </p>
        <div className="row" role="tablist" aria-label="Benchmark mode" style={{ marginTop: 10 }}>
          <button type="button" role="tab" aria-selected={mode === "PRACTICE"} className={mode === "PRACTICE" ? "primary" : "subtle"} onClick={() => setMode("PRACTICE")}>
            Practice mode
          </button>
          <button type="button" role="tab" aria-selected={mode === "UNSEEN"} className={mode === "UNSEEN" ? "primary" : "subtle"} onClick={() => setMode("UNSEEN")}>
            Unseen input mode
          </button>
        </div>
      </div>

      {mode === "PRACTICE" ? (
        <div className="panel">
          <h2>Practice prediction</h2>
          <div className="toolbar">
            <select aria-label="Select practice change" value={practiceId} onChange={(event) => setPracticeId(event.target.value)} style={{ minWidth: 320 }}>
              <option value="">Select one of {workspace.changes.length} practice changes…</option>
              {workspace.changes.map((change) => (
                <option key={change.change_id} value={change.change_id}>
                  {change.change_id} · {change.component_id} · {change.change_type}
                </option>
              ))}
            </select>
            <button type="button" className="primary" disabled={practiceId === "" || running} onClick={() => run({ mode: "PRACTICE", changeId: practiceId })}>
              Run prediction
            </button>
          </div>
          <div className="notice">Practice changes use the official engine directly. Output equals the library API exactly.</div>
        </div>
      ) : (
        <div className="panel">
          <h2>Unseen input — judge-supplied change</h2>
          <div className="notice warn">
            <strong>UNSEEN INPUT — MODEL PREDICTION.</strong> No reference answer key is loaded and no jury data is
            accessed. Results are AEGIS predictions under the published rules.
          </div>
          <div className="form-grid" style={{ marginTop: 12 }}>
            <label className="form-field">
              Change ID (new)
              <input value={custom.change_id} placeholder="e.g. CH900" onChange={(event) => setCustom({ ...custom, change_id: event.target.value })} />
            </label>
            <label className="form-field">
              Component
              <select value={custom.component_id} onChange={(event) => setCustom({ ...custom, component_id: event.target.value })}>
                <option value="">Select component…</option>
                {workspace.components.map((component) => (
                  <option key={component.component_id} value={component.component_id}>
                    {component.component_id} · {component.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              Change type
              <select value={custom.change_type} onChange={(event) => setCustom({ ...custom, change_type: event.target.value })}>
                {CHANGE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="form-field">
              Urgency
              <select value={custom.urgency} onChange={(event) => setCustom({ ...custom, urgency: event.target.value })}>
                <option value="Planned">Planned</option>
                <option value="Emergency">Emergency</option>
              </select>
            </label>
            <label className="form-field" style={{ gridColumn: "1 / -1" }}>
              Description
              <input value={custom.description} placeholder="What the judge-supplied change does" onChange={(event) => setCustom({ ...custom, description: event.target.value })} />
            </label>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="primary"
              disabled={running || custom.change_id === "" || custom.component_id === "" || custom.description === ""}
              onClick={() => run({ mode: "UNSEEN", customChange: custom })}
            >
              Run unseen prediction
            </button>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: "pointer", color: "var(--ink-soft)" }}>Or paste a Changes record as JSON</summary>
            <div className="stack" style={{ marginTop: 8 }}>
              <textarea
                rows={4}
                aria-label="Custom change JSON"
                value={jsonPaste}
                onChange={(event) => setJsonPaste(event.target.value)}
                placeholder='{"change_id": "CH900", "component_id": "S001", "change_type": "API incompatible", "description": "...", "urgency": "Emergency"}'
              />
              <div className="row">
                <button type="button" onClick={loadJson}>Load into form</button>
                {jsonError === null ? null : <span style={{ color: "var(--high)", fontSize: 12 }}>{jsonError}</span>}
              </div>
            </div>
          </details>
        </div>
      )}

      {error !== null ? <ErrorState message={error} /> : null}
      {running ? <LoadingState label="Running official engine" /> : null}

      {active !== null ? (
        <div className="panel fade-swap">
          <div className="row">
            <Tag>{active.label}</Tag>
            <strong>{active.change.change_id}</strong>
            <span className="hint">{active.change.component_id} · {active.change.change_type} · {active.change.urgency}</span>
            <span className="grow" />
            <button
              type="button"
              onClick={() => downloadFile(active.change.change_id + "-prediction.json", JSON.stringify({ label: active.label, change: active.change, result: active.result }, null, 2), "application/json")}
            >
              Export prediction JSON
            </button>
          </div>
          <div style={{ marginTop: 12 }}>
            <ImpactSummary result={active.result} />
          </div>
          <h3 style={{ marginTop: 14 }}>Predicted affected component / risk pairs</h3>
          <DataTable
            columns={columns}
            rows={active.result.impacts}
            getRowId={(entry) => entry.componentId}
            emptyLabel="No components are affected by this change under the supplied rules."
            defaultSort={{ key: "id", direction: "asc" }}
          />
          <p className="hint" style={{ marginTop: 8 }}>
            {active.mode === "UNSEEN"
              ? "Dataset immutability: the temporary dataset containing this change is discarded after analysis; the original " + workspace.changes.length + " Changes records are unchanged."
              : "Official practice output. Direct and indirect paths follow R1–R6 exactly."}
          </p>
        </div>
      ) : (
        <EmptyState title="No prediction run yet">
          Select a practice change or enter a judge-supplied change above. Every result shown here comes from the
          official engine on the loaded dataset.
        </EmptyState>
      )}

      {runs.length >= 2 ? (
        <div className="panel">
          <h2>Compare practice results</h2>
          <div className="toolbar">
            <select aria-label="First comparison run" value={compareA} onChange={(event) => setCompareA(event.target.value)}>
              <option value="">Select run…</option>
              {runs.map((run) => <option key={run.change.change_id} value={run.change.change_id}>{run.change.change_id}</option>)}
            </select>
            <select aria-label="Second comparison run" value={compareB} onChange={(event) => setCompareB(event.target.value)}>
              <option value="">Select run…</option>
              {runs.map((run) => <option key={run.change.change_id} value={run.change.change_id}>{run.change.change_id}</option>)}
            </select>
          </div>
          {runA !== null && runB !== null ? (
            <div className="grid cols-2">
              {[runA, runB].map((run) => (
                <div className="op-card" key={run.change.change_id}>
                  <strong className="mono">{run.change.change_id}</strong>
                  <p className="hint">{run.result.summary.totalAffected} affected · {run.result.summary.high} High · {run.result.summary.degraded} Degraded · {run.result.summary.uncertain} Uncertain</p>
                  <p className="mono" style={{ fontSize: 11, marginTop: 6, wordBreak: "break-all" }}>
                    {run.result.impacts.map((entry) => entry.componentId + ":" + entry.risk).join(" ")}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="hint">Choose two runs to compare their affected component / risk pairs.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
