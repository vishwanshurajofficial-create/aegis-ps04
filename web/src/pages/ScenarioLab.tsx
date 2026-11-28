import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api.js";
import { useWorkspace } from "../data.js";
import { ScenarioBuilder } from "../components/ScenarioBuilder.js";
import { ImpactSummary } from "../components/ImpactSummary.js";
import { PathViewer } from "../components/PathViewer.js";
import { RiskBadge, Tag } from "../components/badges.js";
import { DetailPanel } from "../components/DetailPanel.js";
import { DataTable, type Column } from "../components/DataTable.js";
import { LoadingState, ErrorState, EmptyState } from "../components/states.js";
import type { CounterfactualResult, CounterfactualScenario, ImpactPath, ScenarioOperation } from "../types.js";

function emptyScenario(): CounterfactualScenario {
  return { scenarioId: "SCENARIO-001", title: "Hypothetical dependency assumptions", description: "", operations: [] };
}

interface ComparisonRow extends ImpactPath {
  kind: "added" | "removed" | "changed" | "unchanged";
  beforeRisk: string | null;
  afterRisk: string | null;
}

export function ScenarioLab({
  selectedChangeId,
  onSelectChange,
}: {
  selectedChangeId: string | null;
  onSelectChange: (changeId: string | null) => void;
}): ReactNode {
  const workspace = useWorkspace();
  const [scenario, setScenario] = useState<CounterfactualScenario>(emptyScenario);
  const [result, setResult] = useState<CounterfactualResult | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRow, setSelectedRow] = useState<ComparisonRow | null>(null);

  // Unsaved scenario work survives nothing: warn before the browser discards it.
  useEffect(() => {
    if (scenario.operations.length === 0) return;
    const handler = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [scenario.operations.length]);

  const evaluate = useCallback(() => {
    if (selectedChangeId === null) return;
    setEvaluating(true);
    setError(null);
    void api.evaluateScenario(selectedChangeId, scenario)
      .then((next) => setResult(next))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Scenario evaluation failed"))
      .finally(() => setEvaluating(false));
  }, [selectedChangeId, scenario]);

  const comparisonRows: readonly ComparisonRow[] = useMemo(() => {
    if (result === null) return [];
    const rows: ComparisonRow[] = [];
    for (const path of result.delta.added) rows.push({ ...path, kind: "added", beforeRisk: null, afterRisk: path.risk });
    for (const path of result.delta.removed) rows.push({ ...path, kind: "removed", beforeRisk: path.risk, afterRisk: null });
    for (const change of result.delta.riskChanges) {
      const after = result.counterfactual.impacts.find((impact) => impact.componentId === change.componentId);
      rows.push({
        componentId: change.componentId,
        risk: change.afterRisk,
        hopCount: after?.hopCount ?? 0,
        componentIds: after?.componentIds ?? [],
        edgeIds: after?.edgeIds ?? [],
        kind: "changed",
        beforeRisk: change.beforeRisk,
        afterRisk: change.afterRisk,
      });
    }
    return rows;
  }, [result]);

  const columns: readonly Column<ComparisonRow>[] = useMemo(() => [
    { key: "component", label: "Component", render: (row) => <span className="mono">{row.componentId}</span>, sortValue: (row) => row.componentId },
    {
      key: "change",
      label: "Change",
      render: (row) => (
        <span className="row">
          {row.beforeRisk === null ? null : <RiskBadge risk={row.beforeRisk} />}
          {row.beforeRisk !== null && row.afterRisk !== null ? <span aria-hidden="true">→</span> : null}
          {row.afterRisk === null ? null : <RiskBadge risk={row.afterRisk} />}
          <Tag>{row.kind}</Tag>
        </span>
      ),
    },
    { key: "path", label: "Path under hypothesis", render: (row) => <span className="mono">{row.componentIds.join(" → ") || "—"}</span> },
    { key: "edges", label: "Edges", render: (row) => <span className="mono">{row.edgeIds.join(", ") || "—"}</span> },
  ], []);

  return (
    <div className="stack">
      <div className="panel">
        <h2>Scenario Laboratory</h2>
        <p className="hint">
          Compound counterfactual workspace. Every analysis runs the unchanged official engine on a cloned overlay;
          the original dataset is never mutated. <strong>contractType: null</strong> keeps the edge and drops its known
          contract classification; <strong>EXCLUDE_DEPENDENCY</strong> removes the whole edge from the hypothetical graph.
        </p>
        <div className="toolbar">
          <select
            aria-label="Select practice change"
            value={selectedChangeId ?? ""}
            onChange={(event) => onSelectChange(event.target.value === "" ? null : event.target.value)}
            style={{ minWidth: 320 }}
          >
            <option value="">Select a practice change…</option>
            {workspace.changes.map((change) => (
              <option key={change.change_id} value={change.change_id}>
                {change.change_id} · {change.component_id} · {change.change_type}
              </option>
            ))}
          </select>
          {selectedChangeId === null ? null : <span className="hint">Scenario will be evaluated on {selectedChangeId}.</span>}
        </div>
      </div>

      <div className="panel">
        <h2>Scenario builder</h2>
        <div style={{ marginTop: 12 }}>
          <ScenarioBuilder
            dependencies={workspace.dependencies}
            scenario={scenario}
            onChange={setScenario}
            onEvaluate={evaluate}
            onReset={() => {
              setScenario(emptyScenario());
              setResult(null);
              setSelectedRow(null);
            }}
            evaluating={evaluating}
          />
        </div>
      </div>

      {error !== null ? <ErrorState message={error} /> : null}
      {evaluating ? <LoadingState label="Evaluating hypothetical scenario" /> : null}
      {result === null && !evaluating ? (
        <EmptyState title="Build assumptions and evaluate">
          Add one or more independent assumptions above, then evaluate. Two individually harmless assumptions can
          combine into a real risk change — that interaction is exactly what this workspace exposes.
        </EmptyState>
      ) : null}

      {result !== null ? (
        <>
          <div className="panel fade-swap">
            <div className="row">
              <Tag>HYPOTHETICAL SCENARIO — NOT AN OBSERVED FACT</Tag>
              <span className="mono hint">{result.scenarioId}</span>
            </div>
            <div className="delta-swap" style={{ marginTop: 14 }}>
              <div className="op-card">
                <strong>BASELINE</strong>
                <p className="hint">Official output on the original dataset</p>
                <div style={{ marginTop: 10 }}>
                  <ImpactSummary result={result.baseline} />
                </div>
              </div>
              <div className="swap-arrow" aria-hidden="true">⇄</div>
              <div className="op-card">
                <strong>HYPOTHETICAL</strong>
                <p className="hint">Same engine, cloned overlay with {result.assumptions.length} assumption(s)</p>
                <div style={{ marginTop: 10 }}>
                  <ImpactSummary result={result.counterfactual} />
                </div>
              </div>
            </div>
            <div className="grid cols-4" style={{ marginTop: 14 }}>
              <div className="metric"><div className="metric-label">Affected before / after</div><div className="metric-value">{result.delta.before.totalAffected} → {result.delta.after.totalAffected}</div></div>
              <div className="metric"><div className="metric-label">Newly affected</div><div className="metric-value">{result.delta.counts.added}</div></div>
              <div className="metric"><div className="metric-label">Removed impacts</div><div className="metric-value">{result.delta.counts.removed}</div></div>
              <div className="metric"><div className="metric-label">Risk / path changes</div><div className="metric-value">{result.delta.counts.changedRisk} / {result.delta.counts.changedPath}</div></div>
            </div>
          </div>

          <div className="panel">
            <h2>Changed results</h2>
            <p className="hint">Select a row to inspect the baseline and hypothetical paths side by side.</p>
            <DataTable
              columns={columns}
              rows={comparisonRows}
              getRowId={(row) => row.kind + ":" + row.componentId}
              selectedId={selectedRow === null ? null : selectedRow.kind + ":" + selectedRow.componentId}
              onSelect={setSelectedRow}
              emptyLabel="The scenario changed nothing: same affected components, same risks and same paths."
              defaultSort={{ key: "component", direction: "asc" }}
            />
            <h3 style={{ marginTop: 14 }}>Assumed operations</h3>
            <div style={{ marginTop: 8 }}>
              {result.assumptions.map((operation: ScenarioOperation, index) => (
                <div className="op-card" key={operation.edgeId + index}>
                  <strong className="mono">{operation.edgeId}</strong>{" "}
                  <Tag>{operation.type === "EXCLUDE_DEPENDENCY" ? "EXCLUDE_DEPENDENCY" : "OVERRIDE_DEPENDENCY"}</Tag>
                  <span className="hint"> {operation.assumptionReason}</span>
                </div>
              ))}
            </div>
          </div>

          {selectedRow === null ? null : (
            <div className="split">
              <div className="panel">
                <h2>{selectedRow.componentId} — baseline versus hypothetical</h2>
                <div className="grid cols-2" style={{ marginTop: 12 }}>
                  <div className="op-card">
                    <strong>Baseline path</strong>
                    <div style={{ marginTop: 8 }}>
                      {(() => {
                        const before = result.baseline.impacts.find((impact) => impact.componentId === selectedRow.componentId);
                        return before === undefined
                          ? <p className="hint">Not affected at baseline.</p>
                          : <PathViewer entry={before} />;
                      })()}
                    </div>
                  </div>
                  <div className="op-card fade-swap">
                    <strong>Hypothetical path</strong>
                    <div style={{ marginTop: 8 }}>
                      {(() => {
                        const after = result.counterfactual.impacts.find((impact) => impact.componentId === selectedRow.componentId);
                        return after === undefined
                          ? <p className="hint">Not affected under the hypothesis.</p>
                          : <PathViewer entry={after} />;
                      })()}
                    </div>
                  </div>
                </div>
              </div>
              <DetailPanel title="Comparison" onClose={() => setSelectedRow(null)}>
                <div className="row">
                  {selectedRow.beforeRisk === null ? <Tag>not affected before</Tag> : <RiskBadge risk={selectedRow.beforeRisk} />}
                  <span aria-hidden="true">→</span>
                  {selectedRow.afterRisk === null ? <Tag>not affected after</Tag> : <RiskBadge risk={selectedRow.afterRisk} />}
                </div>
                <p className="hint" style={{ marginTop: 10 }}>
                  Delta rows come from compareImpactResults on the two official outputs. No probabilities are invented;
                  risk is rule-based simulated exposure only.
                </p>
              </DetailPanel>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
