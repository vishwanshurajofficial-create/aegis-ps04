import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api.js";
import { useWorkspace } from "../data.js";
import { DependencyGraph, type GraphHighlight, type Selection } from "../components/DependencyGraph.js";
import { GraphLegend } from "../components/GraphLegend.js";
import { DetailPanel, KeyValue } from "../components/DetailPanel.js";
import { StatusBadge, Tag } from "../components/badges.js";
import { LoadingState } from "../components/states.js";
import type { ChangeImpactResult, ComponentDetail, DependencyDetail } from "../types.js";

const DOMAINS = ["Identity", "Commerce", "Fulfillment", "Billing", "Analytics", "Platform"] as const;

export function ArchitectureExplorer({ focusComponentId }: { focusComponentId: string | null }): ReactNode {
  const workspace = useWorkspace();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [componentDetail, setComponentDetail] = useState<ComponentDetail | null>(null);
  const [edgeDetail, setEdgeDetail] = useState<DependencyDetail | null>(null);
  const [analysis, setAnalysis] = useState<ChangeImpactResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [domain, setDomain] = useState("");
  const [strength, setStrength] = useState("");
  const [evidence, setEvidence] = useState("");
  const [showLabels, setShowLabels] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (focusComponentId === null) return;
    setSelection({ kind: "component", id: focusComponentId });
  }, [focusComponentId]);

  useEffect(() => {
    let cancelled = false;
    setComponentDetail(null);
    setEdgeDetail(null);
    if (selection === null) return;
    if (selection.kind === "component") {
      void api.component(selection.id).then((detail) => {
        if (!cancelled) setComponentDetail(detail);
      });
    } else {
      const dependency = workspace.dependencies.find((item) => item.edge_id === selection.id);
      if (dependency === undefined) return;
      void api.dependencyBetween(dependency.consumer_id, dependency.provider_id).then((detail) => {
        if (!cancelled) setEdgeDetail(detail);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [selection, workspace.dependencies, workspace.version]);

  const highlight: GraphHighlight | null = useMemo(() => {
    if (analysis === null) return null;
    return {
      rootId: analysis.root.componentId,
      entries: analysis.impacts.map((impact) => ({
        componentId: impact.componentId,
        risk: impact.risk,
        componentIds: impact.componentIds,
        edgeIds: impact.edgeIds,
      })),
    };
  }, [analysis]);

  const filteredIds = useMemo(() => {
    if (search.trim() === "") return null;
    const needle = search.trim().toLowerCase();
    return new Set(
      workspace.components
        .filter((component) =>
          component.component_id.toLowerCase().includes(needle) || component.name.toLowerCase().includes(needle))
        .map((component) => component.component_id),
    );
  }, [search, workspace.components]);

  const visibleComponents = filteredIds === null
    ? workspace.components
    : workspace.components.filter((component) => filteredIds.has(component.component_id));
  const visibleDependencies = filteredIds === null
    ? workspace.dependencies
    : workspace.dependencies.filter(
        (dependency) => filteredIds.has(dependency.consumer_id) && filteredIds.has(dependency.provider_id));

  return (
    <div className="stack">
      <div className="panel">
        <h2>Declared architecture</h2>
        <p className="hint">
          {workspace.components.length} components and {workspace.dependencies.length} declared dependency records.
          Arrows show the official direction: provider → consumer (R1). Parallel edges are preserved.
        </p>
        <div className="toolbar">
          <input
            type="search"
            placeholder="Search components"
            aria-label="Search components"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select aria-label="Filter by domain" value={domain} onChange={(event) => setDomain(event.target.value)}>
            <option value="">All domains</option>
            {DOMAINS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select aria-label="Filter by dependency strength" value={strength} onChange={(event) => setStrength(event.target.value)}>
            <option value="">All strengths</option>
            <option value="Hard">Hard</option>
            <option value="Soft">Soft</option>
            <option value="Unknown">Unknown</option>
          </select>
          <select aria-label="Filter by evidence" value={evidence} onChange={(event) => setEvidence(event.target.value)}>
            <option value="">All evidence</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Observed">Observed</option>
            <option value="Inferred">Inferred</option>
          </select>
          <label className="row" style={{ gap: 6 }}>
            <input type="checkbox" checked={showLabels} onChange={(event) => setShowLabels(event.target.checked)} />
            Labels
          </label>
          <span className="grow" />
          <select
            aria-label="Highlight impact of change"
            value={analysis?.changeId ?? ""}
            onChange={(event) => {
              const changeId = event.target.value;
              if (changeId === "") {
                setAnalysis(null);
                return;
              }
              setAnalyzing(true);
              void api.analyze(changeId).then((result) => {
                setAnalysis(result);
                setAnalyzing(false);
              });
            }}
          >
            <option value="">No impact highlight</option>
            {workspace.changes.map((change) => (
              <option key={change.change_id} value={change.change_id}>
                {change.change_id} · {change.component_id} · {change.change_type}
              </option>
            ))}
          </select>
          {analyzing ? <span className="hint">Analyzing…</span> : null}
        </div>
        <DependencyGraph
          components={visibleComponents}
          dependencies={visibleDependencies}
          highlight={highlight}
          filters={{ domain, strength, evidence, showLabels }}
          selection={selection}
          onSelect={setSelection}
        />
        <div style={{ marginTop: 10 }}>
          <GraphLegend />
        </div>
      </div>

      {selection === null ? null : (
        <div className="split">
          <div className="panel">
            {selection.kind === "component" && componentDetail !== null ? (
              <>
                <h2>{componentDetail.component.component_id} — {componentDetail.component.name}</h2>
                <KeyValue
                  items={[
                    { label: "Domain", value: componentDetail.component.domain },
                    { label: "Type", value: componentDetail.component.type },
                    { label: "Criticality", value: <Tag>{componentDetail.component.criticality} (metadata)</Tag> },
                    { label: "Owner", value: componentDetail.component.owner ?? "unknown" },
                    { label: "Version", value: componentDetail.component.version ?? "unknown" },
                  ]}
                />
                <h3 style={{ marginTop: 14 }}>Providers this component depends on</h3>
                <RelationList items={componentDetail.providers} />
                <h3 style={{ marginTop: 14 }}>Consumers that depend on this component</h3>
                <RelationList items={componentDetail.consumers} />
                <h3 style={{ marginTop: 14 }}>Related telemetry evidence</h3>
                {componentDetail.telemetry.length === 0 ? (
                  <p className="hint">No telemetry pairs involve this component in the supplied sample.</p>
                ) : (
                  <div className="table-wrap" style={{ marginTop: 6 }}>
                    <table className="data">
                      <thead><tr><th>Pair</th><th>Status</th><th>Observations</th><th>Reported calls</th></tr></thead>
                      <tbody>
                        {componentDetail.telemetry.map((relationship) => (
                          <tr key={relationship.consumerId + ">" + relationship.providerId}>
                            <td className="mono">{relationship.providerId} → {relationship.consumerId}</td>
                            <td><StatusBadge status={relationship.status} /></td>
                            <td className="mono">{relationship.observationCount}</td>
                            <td className="mono">{relationship.totalReportedCalls}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}
            {selection.kind === "edge" && edgeDetail !== null ? (
              <>
                <h2>Dependency {selection.id}</h2>
                {edgeDetail.dependencies.map((dependency) => (
                  <KeyValue
                    key={dependency.edge_id}
                    items={[
                      { label: "Edge", value: dependency.edge_id },
                      { label: "Provider", value: dependency.provider_id },
                      { label: "Consumer", value: dependency.consumer_id },
                      { label: "Contract", value: dependency.contract_type ?? "unknown" },
                      { label: "Strength", value: dependency.strength ?? "missing" },
                      { label: "Evidence", value: dependency.evidence ?? "missing" },
                    ]}
                  />
                ))}
                <h3 style={{ marginTop: 14 }}>Telemetry reconciliation</h3>
                {edgeDetail.telemetry === null ? (
                  <p className="hint">This directed pair has no declared-observed relationship in the sample.</p>
                ) : (
                  <>
                    <StatusBadge status={edgeDetail.telemetry.status} />
                    <KeyValue
                      items={[
                        { label: "Observations", value: String(edgeDetail.telemetry.observationCount) },
                        { label: "Reported calls", value: String(edgeDetail.telemetry.totalReportedCalls) },
                        { label: "First observed", value: edgeDetail.telemetry.firstObservedAt ?? "n/a" },
                        { label: "Last observed", value: edgeDetail.telemetry.lastObservedAt ?? "n/a" },
                      ]}
                    />
                  </>
                )}
              </>
            ) : null}
            {selection.kind === "component" && componentDetail === null ? <LoadingState label="Loading component detail" /> : null}
            {selection.kind === "edge" && edgeDetail === null ? <LoadingState label="Loading edge detail" /> : null}
          </div>
          <DetailPanel title="Selection" onClose={() => setSelection(null)}>
            <p className="hint">
              {selection.kind === "component" ? "Component detail is shown in the main panel." : "Edge detail is shown in the main panel."}
            </p>
            {analysis === null ? null : (
              <div style={{ marginTop: 12 }}>
                <h3>Impact highlight</h3>
                <p className="hint">
                  Highlighting <span className="mono">{analysis.changeId}</span>: root {analysis.root.componentId},{" "}
                  {analysis.summary.totalAffected} affected ({analysis.summary.high} High, {analysis.summary.degraded} Degraded,{" "}
                  {analysis.summary.uncertain} Uncertain). Edge colours come from this analysis only.
                </p>
              </div>
            )}
          </DetailPanel>
        </div>
      )}
    </div>
  );
}

function RelationList({ items }: { items: readonly { dependency: { edge_id: string; consumer_id: string; provider_id: string; contract_type: string | null; strength: string | null; evidence: string | null }; component: { component_id: string; name: string } | null }[] }): ReactNode {
  if (items.length === 0) return <p className="hint">None in the declared inventory.</p>;
  return (
    <div className="table-wrap" style={{ marginTop: 6 }}>
      <table className="data">
        <thead><tr><th>Edge</th><th>Pair</th><th>Contract</th><th>Strength</th><th>Evidence</th></tr></thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.dependency.edge_id}>
              <td className="mono">{item.dependency.edge_id}</td>
              <td className="mono">{item.dependency.provider_id} → {item.dependency.consumer_id}{item.component === null ? "" : " (" + item.component.name + ")"}</td>
              <td>{item.dependency.contract_type ?? "unknown"}</td>
              <td>{item.dependency.strength ?? "missing"}</td>
              <td>{item.dependency.evidence ?? "missing"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
