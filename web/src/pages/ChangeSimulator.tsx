import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, downloadFile } from "../api.js";
import { useWorkspace } from "../data.js";
import { DataTable, type Column } from "../components/DataTable.js";
import { ImpactSummary } from "../components/ImpactSummary.js";
import { PathViewer } from "../components/PathViewer.js";
import { EvidencePanel } from "../components/EvidencePanel.js";
import { RiskBadge } from "../components/badges.js";
import { DetailPanel } from "../components/DetailPanel.js";
import { LoadingState, ErrorState, EmptyState } from "../components/states.js";
import type { ChangeImpactResult, ImpactEntry } from "../types.js";

const RISKS = ["High", "Degraded", "Uncertain"] as const;

export function ChangeSimulator({
  selectedChangeId,
  onSelectChange,
  openComponent,
}: {
  selectedChangeId: string | null;
  onSelectChange: (changeId: string | null) => void;
  openComponent: (componentId: string) => void;
}): ReactNode {
  const workspace = useWorkspace();
  const [result, setResult] = useState<ChangeImpactResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<ImpactEntry | null>(null);

  useEffect(() => {
    if (selectedChangeId === null) return;
    setRunning(true);
    setError(null);
    setSelectedEntry(null);
    void api.analyze(selectedChangeId)
      .then((next) => setResult(next))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Analysis failed"))
      .finally(() => setRunning(false));
  }, [selectedChangeId, workspace.version]);

  const domainOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const component of workspace.components) map.set(component.component_id, component.domain);
    return map;
  }, [workspace.components]);

  const nameOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const component of workspace.components) map.set(component.component_id, component.name);
    return map;
  }, [workspace.components]);

  const rows = useMemo(() => {
    if (result === null) return [];
    const needle = search.trim().toLowerCase();
    return result.impacts.filter((entry) => {
      if (riskFilter !== "" && entry.risk !== riskFilter) return false;
      if (domainFilter !== "" && domainOf.get(entry.componentId) !== domainFilter) return false;
      if (needle === "") return true;
      return entry.componentId.toLowerCase().includes(needle) || (nameOf.get(entry.componentId) ?? "").toLowerCase().includes(needle);
    });
  }, [result, search, riskFilter, domainFilter, domainOf, nameOf]);

  const columns: readonly Column<ImpactEntry>[] = useMemo(() => [
    { key: "componentId", label: "Component", render: (entry) => <span className="mono">{entry.componentId}</span>, sortValue: (entry) => entry.componentId },
    { key: "name", label: "Name", render: (entry) => nameOf.get(entry.componentId) ?? "—", sortValue: (entry) => nameOf.get(entry.componentId) ?? "" },
    { key: "domain", label: "Domain", render: (entry) => domainOf.get(entry.componentId) ?? "—", sortValue: (entry) => domainOf.get(entry.componentId) ?? "" },
    { key: "risk", label: "Risk", render: (entry) => <RiskBadge risk={entry.risk} />, sortValue: (entry) => ({ Uncertain: 1, Degraded: 2, High: 3 }[entry.risk]) },
    { key: "hops", label: "Hops", render: (entry) => <span className="mono">{entry.hopCount}</span>, sortValue: (entry) => entry.hopCount },
    {
      key: "path",
      label: "Path",
      render: (entry) => <span className="mono">{entry.componentIds.join(" → ")}</span>,
      sortValue: (entry) => entry.componentIds.join(">"),
    },
    {
      key: "evidence",
      label: "Supporting edges",
      render: (entry) => (
        <span>
          {entry.pathDependencies.map((dependency) => (
            <span key={dependency.edge_id} className="badge neutral" style={{ marginRight: 4 }}>
              {dependency.edge_id} · {dependency.contract_type ?? "contract unknown"} · {dependency.strength ?? "missing"} · {dependency.evidence ?? "missing"}
            </span>
          ))}
        </span>
      ),
    },
  ], [domainOf, nameOf]);

  return (
    <div className="stack">
      <div className="panel">
        <h2>Change Simulator</h2>
        <p className="hint">
          Runs the official engine (createImpactEngine · analyzeChange) on the loaded dataset. The UI never recalculates risk.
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
                {change.change_id} · {change.component_id} · {change.change_type} · {change.urgency}
              </option>
            ))}
          </select>
          {running ? <span className="hint">Running official analysis…</span> : null}
          {result === null ? null : (
            <button
              type="button"
              onClick={() => downloadFile(result.changeId + "-impact.json", JSON.stringify(result, null, 2), "application/json")}
            >
              Export result JSON
            </button>
          )}
        </div>
        <div className="notice">
          These outputs represent simulated risk exposure under the supplied dataset and rules.
          They are not real-world outage predictions. Urgency and criticality are metadata and never alter risk.
        </div>
      </div>

      {error !== null ? <ErrorState message={error} /> : null}
      {result === null && selectedChangeId === null ? (
        <EmptyState title="Select a change to analyze">
          Choose any of the {workspace.changes.length} practice changes above. AEGIS computes direct and indirect
          exposure with the official R1–R6 rules and shows the exact dependency paths behind every result.
        </EmptyState>
      ) : null}
      {result === null && selectedChangeId !== null && running ? <LoadingState label="Analyzing change" /> : null}

      {result !== null ? (
        <>
          <div className="panel">
            <h2>
              {workspace.changes.find((change) => change.change_id === result.changeId)?.description ?? result.changeId}
            </h2>
            <p className="hint">
              Change <span className="mono">{result.changeId}</span> on{" "}
              <span className="mono">{result.root.componentId}</span>
            </p>
            <div style={{ marginTop: 12 }}>
              <ImpactSummary result={result} />
            </div>
          </div>

          <div className="panel">
            <h2>Impact detail</h2>
            <div className="toolbar">
              <input
                type="search"
                placeholder="Search component or name"
                aria-label="Search impact results"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select aria-label="Filter by risk" value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)}>
                <option value="">All risks</option>
                {RISKS.map((risk) => <option key={risk} value={risk}>{risk}</option>)}
              </select>
              <select aria-label="Filter by domain" value={domainFilter} onChange={(event) => setDomainFilter(event.target.value)}>
                <option value="">All domains</option>
                {["Identity", "Commerce", "Fulfillment", "Billing", "Analytics", "Platform"].map((domain) => (
                  <option key={domain} value={domain}>{domain}</option>
                ))}
              </select>
              <span className="grow" />
              <span className="hint">{rows.length} of {result.impacts.length} affected components shown</span>
            </div>
            <DataTable
              columns={columns}
              rows={rows}
              getRowId={(entry) => entry.componentId}
              selectedId={selectedEntry?.componentId}
              onSelect={setSelectedEntry}
              emptyLabel="No impact rows match the current filters."
              defaultSort={{ key: "componentId", direction: "asc" }}
            />
          </div>

          {selectedEntry === null ? null : (
            <div className="split">
              <div className="panel">
                <h2>{selectedEntry.componentId} — {nameOf.get(selectedEntry.componentId) ?? ""}</h2>
                <div className="row" style={{ margin: "8px 0" }}>
                  <RiskBadge risk={selectedEntry.risk} />
                  <span className="hint">{selectedEntry.hopCount} hop(s) from the root</span>
                  <button type="button" className="subtle" onClick={() => openComponent(selectedEntry.componentId)}>
                    Open in Architecture Explorer
                  </button>
                </div>
                <h3>Selected path</h3>
                <div style={{ marginTop: 8 }}>
                  <PathViewer entry={selectedEntry} />
                </div>
                <h3 style={{ marginTop: 16 }}>Evidence behind this path</h3>
                <div style={{ marginTop: 8 }}>
                  <EvidencePanel entry={selectedEntry} />
                </div>
              </div>
              <DetailPanel title="Why this risk?" onClose={() => setSelectedEntry(null)}>
                <p className="hint">
                  Path risk is the weakest edge along the selected path (R5). Component risk is the strongest
                  available path to the component. Alternative paths that are stronger win; ties break by
                  shortest path, then lexicographic edge and component IDs.
                </p>
                <div style={{ marginTop: 12 }}>
                  <PathViewer entry={selectedEntry} />
                </div>
              </DetailPanel>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
