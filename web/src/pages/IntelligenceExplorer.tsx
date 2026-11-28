import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, downloadFile } from "../api.js";
import { useWorkspace } from "../data.js";
import { DataTable, type Column } from "../components/DataTable.js";
import { StatusBadge, Tag } from "../components/badges.js";
import { DetailPanel, KeyValue } from "../components/DetailPanel.js";
import { LoadingState, ErrorState } from "../components/states.js";
import type { RelationshipReconciliation, TelemetryReconciliationReport } from "../types.js";

const STATUS_ORDER = ["DECLARED_AND_OBSERVED", "DECLARED_NOT_OBSERVED_IN_SAMPLE", "OBSERVED_NOT_DECLARED"] as const;

const STATUS_COPY: Record<string, { title: string; body: string }> = {
  DECLARED_AND_OBSERVED: {
    title: "Declared and observed",
    body: "The directed pair is in the declared dependency inventory and has matching telemetry observations in the supplied sample.",
  },
  DECLARED_NOT_OBSERVED_IN_SAMPLE: {
    title: "Declared, not observed in this sample",
    body: "The relationship is contractually declared but has no matching observations in this sample window. This is not a dead dependency — the sample window and instrumentation may simply not cover it.",
  },
  OBSERVED_NOT_DECLARED: {
    title: "Observed, not declared",
    body: "The telemetry sample shows directed interaction pairs that are absent from the exact declared inventory. These are candidate discrepancies requiring investigation; they are never inserted into the official dependency graph.",
  },
};

export function IntelligenceExplorer({ openComponent }: { openComponent: (componentId: string) => void }): ReactNode {
  const workspace = useWorkspace();
  const [report, setReport] = useState<TelemetryReconciliationReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<(typeof STATUS_ORDER)[number]>("DECLARED_AND_OBSERVED");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<RelationshipReconciliation | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void api.reconciliation()
      .then((result) => {
        if (!cancelled) setReport(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Reconciliation failed");
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.version]);

  const rows = useMemo(() => {
    if (report === null) return [];
    const needle = search.trim().toLowerCase();
    return report.relationships
      .filter((relationship) => relationship.status === tab)
      .filter((relationship) =>
        needle === ""
        || relationship.consumerId.toLowerCase().includes(needle)
        || relationship.providerId.toLowerCase().includes(needle));
  }, [report, tab, search]);

  const columns: readonly Column<RelationshipReconciliation>[] = useMemo(() => [
    {
      key: "pair",
      label: "Directed pair",
      render: (row) => <span className="mono">{row.providerId} → {row.consumerId}</span>,
      sortValue: (row) => row.providerId + ">" + row.consumerId,
    },
    {
      key: "edges",
      label: "Declared edges",
      render: (row) => row.declaredEdges.length === 0
        ? <span style={{ color: "var(--ink-muted)" }}>none</span>
        : row.declaredEdges.map((dependency) => (
            <Tag key={dependency.edge_id}>{dependency.edge_id} · {dependency.contract_type ?? "contract unknown"}</Tag>
          )),
      sortValue: (row) => row.declaredEdges.map((dependency) => dependency.edge_id).join(","),
    },
    { key: "observations", label: "Observations", render: (row) => <span className="mono">{row.observationCount}</span>, sortValue: (row) => row.observationCount },
    { key: "calls", label: "Reported calls", render: (row) => <span className="mono">{row.totalReportedCalls}</span>, sortValue: (row) => row.totalReportedCalls },
    {
      key: "status",
      label: "OK / Retry / Timeout",
      render: (row) => <span className="mono">{row.statusObservationCounts.OK} / {row.statusObservationCounts.Retry} / {row.statusObservationCounts.Timeout}</span>,
    },
    { key: "median", label: "Median latency", render: (row) => <span className="mono">{row.latencyMs.median ?? "n/a"} ms</span>, sortValue: (row) => row.latencyMs.median ?? -1 },
  ], []);

  if (error !== null) return <ErrorState message={error} />;
  if (report === null) return <LoadingState label="Reconciling telemetry" />;

  return (
    <div className="stack">
      <div className="panel">
        <h2>Intelligence Explorer — architecture versus observation</h2>
        <p className="hint">
          Real reconciliation from reconcileTelemetry: {report.scope.declaredDependencyCount} declared dependency records,
          { " " }{report.scope.telemetryObservationCount} telemetry observations, {report.scope.declaredUniquePairCount} declared unique directed pairs,
          { " " }{report.scope.observedUniquePairCount} observed unique pairs.
        </p>
        <div className="notice warn" style={{ marginTop: 10 }}>
          <strong>Sample limitation.</strong> Everything on this page is bounded by the supplied telemetry sample.
          Absence of observations is not proof that a relationship is inactive, and an observation is evidence of an
          interaction — not a confirmed contractual dependency.
        </div>
        <div className="toolbar">
          {STATUS_ORDER.map((status) => {
            const count = report.relationships.filter((relationship) => relationship.status === status).length;
            return (
              <button
                key={status}
                type="button"
                className={tab === status ? "primary" : "subtle"}
                onClick={() => {
                  setTab(status);
                  setSelected(null);
                }}
              >
                {STATUS_COPY[status]?.title} ({count})
              </button>
            );
          })}
          <span className="grow" />
          <button type="button" onClick={() => downloadFile("telemetry-reconciliation.json", JSON.stringify(report, null, 2), "application/json")}>
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              void api.reconciliationMarkdown().then((markdown) => downloadFile("telemetry-reconciliation.md", markdown, "text/markdown"));
            }}
          >
            Export Markdown
          </button>
        </div>
        <p className="hint">{STATUS_COPY[tab]?.body}</p>
        <div className="toolbar">
          <input
            type="search"
            placeholder="Search by consumer or provider"
            aria-label="Search relationships"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <span className="grow" />
          <span className="hint">{rows.length} relationships in this category</span>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          getRowId={(row) => row.providerId + ">" + row.consumerId}
          selectedId={selected === null ? null : selected.providerId + ">" + selected.consumerId}
          onSelect={setSelected}
          emptyLabel="No relationships match this category and search."
          defaultSort={{ key: "pair", direction: "asc" }}
        />
      </div>

      {selected === null ? null : (
        <div className="split">
          <div className="panel">
            <h2>{selected.providerId} → {selected.consumerId}</h2>
            <div style={{ margin: "10px 0" }}>
              <StatusBadge status={selected.status} />
            </div>
            <KeyValue
              items={[
                { label: "Consumer", value: <span className="mono">{selected.consumerId}</span> },
                { label: "Provider", value: <span className="mono">{selected.providerId}</span> },
                {
                  label: "Declared edges",
                  value: selected.declaredEdges.length === 0
                    ? "none in the official inventory"
                    : selected.declaredEdges.map((dependency) => (
                        <div key={dependency.edge_id} className="mono">
                          {dependency.edge_id} · {dependency.contract_type ?? "contract unknown"} · {dependency.strength ?? "strength missing"} · {dependency.evidence ?? "evidence missing"}
                        </div>
                      )),
                },
                { label: "Observations", value: String(selected.observationCount) },
                { label: "Reported calls", value: String(selected.totalReportedCalls) },
                {
                  label: "Status counts",
                  value: <span className="mono">{selected.statusObservationCounts.OK} OK / {selected.statusObservationCounts.Retry} Retry / {selected.statusObservationCounts.Timeout} Timeout</span>,
                },
                {
                  label: "Calls by status",
                  value: <span className="mono">{selected.reportedCallsByStatus.OK} / {selected.reportedCallsByStatus.Retry} / {selected.reportedCallsByStatus.Timeout}</span>,
                },
                {
                  label: "Latency (ms)",
                  value: <span className="mono">min {selected.latencyMs.min ?? "n/a"} · median {selected.latencyMs.median ?? "n/a"} · mean {selected.latencyMs.mean ?? "n/a"} · p95 {selected.latencyMs.p95 ?? "n/a"} · max {selected.latencyMs.max ?? "n/a"}</span>,
                },
                { label: "First observed", value: <span className="mono">{selected.firstObservedAt ?? "n/a"}</span> },
                { label: "Last observed", value: <span className="mono">{selected.lastObservedAt ?? "n/a"}</span> },
              ]}
            />
            <p className="hint" style={{ marginTop: 10 }}>
              Observation count counts telemetry rows; reported calls are the summed call totals inside those rows. The two are never conflated.
            </p>
          </div>
          <DetailPanel title="Investigate" onClose={() => setSelected(null)}>
            <div className="stack">
              <button type="button" onClick={() => openComponent(selected.providerId)}>Open provider in Architecture Explorer</button>
              <button type="button" onClick={() => openComponent(selected.consumerId)}>Open consumer in Architecture Explorer</button>
              <p className="hint">
                {selected.status === "OBSERVED_NOT_DECLARED"
                  ? "Investigate this communication path before proposing any change to the official dependency inventory. The official graph is never modified by telemetry."
                  : selected.status === "DECLARED_NOT_OBSERVED_IN_SAMPLE"
                    ? "Check the observation window and instrumentation coverage before treating this relationship as inactive."
                    : "Architecture and observation agree for this pair within the sample window."}
              </p>
            </div>
          </DetailPanel>
        </div>
      )}
    </div>
  );
}
