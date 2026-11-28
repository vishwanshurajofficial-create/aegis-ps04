import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api.js";
import { useWorkspace } from "../data.js";
import { DataTable, type Column } from "../components/DataTable.js";
import { MetricCard } from "../components/MetricCard.js";
import { RiskBadge, Tag } from "../components/badges.js";
import { DetailPanel } from "../components/DetailPanel.js";
import { PathViewer } from "../components/PathViewer.js";
import { LoadingState, ErrorState, EmptyState } from "../components/states.js";
import type { UncertaintyFrontierEntry, UncertaintyFrontierResult } from "../types.js";

const OUTCOME_TEXT: Record<string, string> = {
  CHANGES_AFFECTED_SET: "Changes the affected set",
  CHANGES_RISK: "Changes a risk classification",
  CHANGES_PATH: "Changes a selected path",
  NO_CHANGE_TO_BEST_RESULT: "No change to the best result",
  NOT_RELEVANT: "Structurally not relevant to this change",
};

export function UncertaintyFrontier({
  selectedChangeId,
  onSelectChange,
}: {
  selectedChangeId: string | null;
  onSelectChange: (changeId: string | null) => void;
}): ReactNode {
  const workspace = useWorkspace();
  const [result, setResult] = useState<UncertaintyFrontierResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<UncertaintyFrontierEntry | null>(null);
  const [relevantOnly, setRelevantOnly] = useState(false);

  useEffect(() => {
    if (selectedChangeId === null) return;
    setLoading(true);
    setError(null);
    setSelected(null);
    void api.frontier(selectedChangeId)
      .then((next) => setResult(next))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Frontier analysis failed"))
      .finally(() => setLoading(false));
  }, [selectedChangeId, workspace.version]);

  const rows = useMemo(() => {
    if (result === null) return [];
    return result.frontier.filter((entry) => !relevantOnly || entry.relevant);
  }, [result, relevantOnly]);

  const columns: readonly Column<UncertaintyFrontierEntry>[] = useMemo(() => [
    { key: "edge", label: "Edge", render: (entry) => <span className="mono">{entry.dependency.edge_id}</span>, sortValue: (entry) => entry.dependency.edge_id },
    { key: "consumer", label: "Consumer", render: (entry) => <span className="mono">{entry.dependency.consumer_id}</span>, sortValue: (entry) => entry.dependency.consumer_id },
    { key: "provider", label: "Provider", render: (entry) => <span className="mono">{entry.dependency.provider_id}</span>, sortValue: (entry) => entry.dependency.provider_id },
    {
      key: "record",
      label: "Strength / Evidence / Contract",
      render: (entry) => <span className="mono">
        {entry.dependency.strength ?? "missing"} / {entry.dependency.evidence ?? "missing"} / {entry.dependency.contract_type ?? "unknown"}
      </span>,
    },
    { key: "risk", label: "Official R4 risk", render: () => <RiskBadge risk="Uncertain" /> },
    {
      key: "telemetry",
      label: "Telemetry",
      render: (entry) => entry.telemetry.found
        ? <span className="mono">{entry.telemetry.observationCount} observations</span>
        : <span style={{ color: "var(--ink-muted)" }}>none in sample</span>,
      sortValue: (entry) => entry.telemetry.observationCount,
    },
    {
      key: "relevance",
      label: "Structural relevance",
      render: (entry) => entry.relevant ? <Tag>Relevant</Tag> : <span style={{ color: "var(--ink-muted)" }}>Not relevant</span>,
    },
    {
      key: "outcome",
      label: "Hypothetical promotion outcome",
      render: (entry) => (
        <span>
          {OUTCOME_TEXT[entry.outcome] ?? entry.outcome}
          {entry.differenceCount > 0 ? <span className="hint"> · {entry.differenceCount} differences</span> : null}
        </span>
      ),
    },
  ], []);

  return (
    <div className="stack">
      <div className="panel">
        <h2>Uncertainty Frontier</h2>
        <p className="hint">
          Uses the real analyzeUncertaintyFrontier engine. Each R4-uncertain dependency is tested with a single
          hypothetical promotion to Hard + Confirmed and the exact difference is reported. Missing telemetry never
          means safe, and observed telemetry never confirms a contract.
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
          <label className="row" style={{ gap: 6 }}>
            <input type="checkbox" checked={relevantOnly} onChange={(event) => setRelevantOnly(event.target.checked)} />
            Relevant frontier only
          </label>
        </div>
      </div>

      {error !== null ? <ErrorState message={error} /> : null}
      {result === null && selectedChangeId === null ? (
        <EmptyState title="Select a change to map its uncertainty frontier">
          AEGIS reports which uncertain dependencies are structurally able to change the outcome for this specific
          change, and which promotions would leave the best result unchanged.
        </EmptyState>
      ) : null}
      {loading ? <LoadingState label="Computing uncertainty frontier" /> : null}

      {result !== null ? (
        <>
          <div className="grid cols-4">
            <MetricCard label="Baseline affected" value={result.baseline.summary.totalAffected} note="Official engine output" />
            <MetricCard label="Uncertain dependencies" value={result.summary.uncertainDependencyCount} note="R4-uncertain in the whole inventory" />
            <MetricCard label="Relevant frontier" value={result.summary.relevantFrontierCount} note="Structurally able to change this change's outcome" />
            <MetricCard
              label="Outcome-changing / no-change"
              value={result.summary.outcomeChangingCount + " / " + result.summary.noChangeToBestResultCount}
              note="Under the tested single promotion"
            />
          </div>

          <div className="panel">
            <h2>Frontier table</h2>
            <DataTable
              columns={columns}
              rows={rows}
              getRowId={(entry) => entry.dependency.edge_id}
              selectedId={selected?.dependency.edge_id}
              onSelect={setSelected}
              emptyLabel="No uncertain dependencies match this filter."
              defaultSort={{ key: "edge", direction: "asc" }}
            />
          </div>

          {selected === null ? null : (
            <div className="split">
              <div className="panel">
                <h2>{selected.dependency.edge_id}</h2>
                <div className="row" style={{ margin: "8px 0" }}>
                  <RiskBadge risk="Uncertain" />
                  {selected.relevant ? <Tag>Structurally relevant</Tag> : <Tag>Not relevant</Tag>}
                  <span className="hint">{OUTCOME_TEXT[selected.outcome] ?? selected.outcome}</span>
                </div>
                <h3>Original dependency record</h3>
                <PathViewer
                  entry={{ componentId: selected.dependency.consumer_id, risk: "Uncertain", hopCount: 1, componentIds: [selected.dependency.provider_id, selected.dependency.consumer_id], edgeIds: [selected.dependency.edge_id] }}
                  dependencies={[selected.dependency]}
                />
                <h3 style={{ marginTop: 14 }}>Why is this dependency uncertain?</h3>
                <div className="row" style={{ marginTop: 6 }}>
                  {selected.uncertaintyReasons.map((reason) => <Tag key={reason}>{reason.replace(/_/g, " ").toLowerCase()}</Tag>)}
                </div>
                <h3 style={{ marginTop: 14 }}>Telemetry observation status</h3>
                <p className="hint">
                  {selected.telemetry.found
                    ? selected.telemetry.observationCount + " observations · " + selected.telemetry.totalReportedCalls + " reported calls · median latency " + (selected.telemetry.latencyMs.median ?? "n/a") + " ms. Observations are evidence of interaction only."
                    : "No matching observations in the supplied sample. This does not establish that the dependency is inactive or safe."}
                </p>
                {selected.promotion === null ? (
                  <p className="hint" style={{ marginTop: 14 }}>
                    This dependency is structurally not relevant to {result.changeId}: promoting it cannot change the
                    strongest result for any component in this change's impact set.
                  </p>
                ) : (
                  <>
                    <h3 style={{ marginTop: 14 }}>Hypothetical promotion (Hard + Confirmed)</h3>
                    <div className="notice warn" style={{ marginTop: 6 }}>
                      <strong>HYPOTHETICAL SCENARIO — NOT AN OBSERVED FACT.</strong> This promotion exists only to
                      measure sensitivity; the source record is unchanged.
                    </div>
                    <div className="grid cols-2" style={{ marginTop: 10 }}>
                      <div className="op-card">
                        <strong>Baseline path (strongest)</strong>
                        <p className="hint">{result.baseline.impacts.find((impact) => impact.componentId === selected.dependency.consumer_id)?.componentIds.join(" → ") ?? "not affected at baseline"}</p>
                      </div>
                      <div className="op-card fade-swap">
                        <strong>Hypothetical best path</strong>
                        <p className="hint">{selected.promotion.counterfactual.impacts.find((impact) => impact.componentId === selected.dependency.consumer_id)?.componentIds.join(" → ") ?? "not affected under promotion"}</p>
                      </div>
                    </div>
                    <h3 style={{ marginTop: 14 }}>Exact comparison</h3>
                    <p className="hint">
                      {selected.promotion.delta.counts.added} added · {selected.promotion.delta.counts.removed} removed ·{" "}
                      {selected.promotion.delta.counts.changedRisk} risk changes · {selected.promotion.delta.counts.changedPath} path changes
                    </p>
                    {selected.promotion.delta.riskChanges.map((change) => (
                      <div className="row" key={change.componentId} style={{ marginTop: 6 }}>
                        <span className="mono">{change.componentId}</span>
                        <RiskBadge risk={change.beforeRisk} />
                        <span aria-hidden="true">→</span>
                        <RiskBadge risk={change.afterRisk} />
                      </div>
                    ))}
                  </>
                )}
              </div>
              <DetailPanel title="Interpretation rules" onClose={() => setSelected(null)}>
                <ul style={{ margin: "0 0 0 18px", padding: 0, color: "var(--ink-soft)", fontSize: 12.5 }}>
                  <li style={{ marginBottom: 8 }}>Official classification stays Uncertain until real evidence changes the record.</li>
                  <li style={{ marginBottom: 8 }}>Structural relevance comes from the dependency graph, not from telemetry.</li>
                  <li style={{ marginBottom: 8 }}>A no-change outcome means this promotion does not change the strongest result — not that the dependency is unimportant.</li>
                  <li>One promotion is applied per edge; compound assumptions live in the Scenario Laboratory.</li>
                </ul>
              </DetailPanel>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
