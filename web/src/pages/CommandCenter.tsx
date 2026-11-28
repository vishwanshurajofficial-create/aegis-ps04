import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api.js";
import { useWorkspace } from "../data.js";
import { MetricCard } from "../components/MetricCard.js";
import { LoadingState, ErrorState } from "../components/states.js";
import type { Overview } from "../types.js";
import type { NavKey } from "../components/AppShell.js";

export function CommandCenter({ openChange }: { openChange: (changeId: string, target: "simulator" | "proof" | "uncertainty") => void }): ReactNode {
  const workspace = useWorkspace();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void api.overview()
      .then((result) => {
        if (!cancelled) setOverview(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Overview failed");
      });
    return () => {
      cancelled = true;
    };
  }, [workspace.version]);

  if (error !== null) return <ErrorState message={error} />;
  if (overview === null) return <LoadingState label="Computing ecosystem overview" />;

  const topChanges = [...overview.changeSummaries].sort((a, b) => b.totalAffected - a.totalAffected).slice(0, 6);

  return (
    <div className="stack">
      <div className="panel">
        <h2>Ecosystem overview</h2>
        <p className="hint">Every number is computed from the loaded workbook and the deterministic engines at load time.</p>
        <div className="grid cols-4" style={{ marginTop: 12 }}>
          <MetricCard label="Components" value={overview.dataset.components} />
          <MetricCard label="Declared dependencies" value={overview.dataset.dependencies} note={overview.dataset.uniqueDirectedPairs + " unique directed pairs"} />
          <MetricCard label="Telemetry observations" value={overview.dataset.telemetryObservations} />
          <MetricCard label="Practice changes" value={overview.dataset.changes} note={overview.dataset.rules + " official rules loaded"} />
        </div>
        <div className="grid cols-3" style={{ marginTop: 12 }}>
          <MetricCard label="Risk across all practice changes" value={overview.riskTotalsAcrossChanges.high + " / " + overview.riskTotalsAcrossChanges.degraded + " / " + overview.riskTotalsAcrossChanges.uncertain} note="High / Degraded / Uncertain impact entries, summed" />
          <MetricCard label="Dependency cycles" value={overview.cycles} note="Detected in the declared graph" />
          <MetricCard label="R4-uncertain dependencies" value={overview.uncertainDependencies} note="Official classification, strength/evidence driven" />
        </div>
      </div>

      <div className="grid cols-2">
        <div className="panel">
          <h2>Architecture reconciliation</h2>
          <p className="hint">Declared inventory versus the supplied telemetry sample.</p>
          <div className="grid cols-3" style={{ marginTop: 12 }}>
            <MetricCard label="Declared and observed" value={overview.reconciliation.declaredAndObserved} />
            <MetricCard label="Declared, not observed in sample" value={overview.reconciliation.declaredNotObservedInSample} note="Not proof of inactivity" />
            <MetricCard label="Observed, not declared" value={overview.reconciliation.observedNotDeclared} note="Candidate discrepancies only" />
          </div>
        </div>
        <div className="panel">
          <h2>Investigation priorities</h2>
          <ul style={{ margin: "10px 0 0 18px", padding: 0, color: "var(--ink-soft)" }}>
            <li style={{ marginBottom: 6 }}>{overview.uncertainDependencies} dependencies carry R4 uncertainty — clarify strength, evidence or ownership.</li>
            <li style={{ marginBottom: 6 }}>{overview.reconciliation.declaredNotObservedInSample} declared relationships have no matching observations in this sample window.</li>
            <li style={{ marginBottom: 6 }}>{overview.reconciliation.observedNotDeclared} observed directed pairs are absent from the declared inventory.</li>
            <li>{overview.cycles} dependency cycles exist; traversal handles them without discarding valid paths.</li>
          </ul>
        </div>
      </div>

      <div className="panel">
        <h2>Selected practice changes</h2>
        <p className="hint">Largest simulated impact first. Select one to run the full analysis.</p>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table className="data">
            <thead>
              <tr><th>Change</th><th>Component</th><th>Type</th><th>Affected</th><th>High</th><th>Degraded</th><th>Uncertain</th><th>Max hops</th><th /></tr>
            </thead>
            <tbody>
              {topChanges.map((row) => (
                <tr key={row.changeId}>
                  <td className="mono">{row.changeId}</td>
                  <td className="mono">{row.componentId}</td>
                  <td>{row.changeType}</td>
                  <td className="mono">{row.totalAffected}</td>
                  <td className="mono">{row.high}</td>
                  <td className="mono">{row.degraded}</td>
                  <td className="mono">{row.uncertain}</td>
                  <td className="mono">{row.maxHopCount}</td>
                  <td>
                    <button type="button" className="subtle" onClick={() => openChange(row.changeId, "simulator")}>
                      Analyze {row.changeId}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid cols-2">
        <div className="panel">
          <h2>Quick actions</h2>
          <div className="row" style={{ marginTop: 10 }}>
            <a href="#/simulator">Run a change analysis</a>
            <a href="#/architecture">Explore architecture</a>
            <a href="#/uncertainty">Investigate an uncertain dependency</a>
            <a href="#/scenarios">Build a scenario</a>
            <a href="#/proof">Generate a Change Proof</a>
            <a href="#/benchmark">Open Benchmark Console</a>
          </div>
        </div>
        <div className="panel">
          <h2>Data integrity</h2>
          <dl className="kv" style={{ marginTop: 10 }}>
            <dt>Dataset validation</dt><dd>{workspace.status.validationPassed ? "Passed" : "Not loaded"}</dd>
            <dt>Required rules</dt><dd>{workspace.status.rulesPresent ? "R1–R6 present" : "Incomplete"}</dd>
            <dt>Workbook schema</dt><dd>{workspace.status.loaded ? "All five sheets conform" : "—"}</dd>
            <dt>Analysis engine</dt><dd>{workspace.status.engineAvailable ? "Available" : "Unavailable"}</dd>
          </dl>
          {workspace.status.errors.length === 0 ? null : (
            <div className="notice warn" style={{ marginTop: 10 }}>
              {workspace.status.errors.map((error) => <div key={error.message}>{error.code}: {error.message}</div>)}
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <h2>Recent local analysis runs</h2>
        <p className="hint">In-memory session activity only. Persisted reports live under reports/ and are generated by the CLI tools.</p>
        {overview.sessionRuns.length === 0 ? (
          <p style={{ marginTop: 10, color: "var(--ink-muted)" }}>No analyses have been run in this session yet.</p>
        ) : (
          <div className="table-wrap" style={{ marginTop: 10 }}>
            <table className="data">
              <thead><tr><th>Kind</th><th>Target</th><th>At</th></tr></thead>
              <tbody>
                {overview.sessionRuns.slice(0, 10).map((run) => (
                  <tr key={run.id}>
                    <td>{run.kind}</td>
                    <td className="mono">{run.target}</td>
                    <td className="mono">{run.at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export type { NavKey };
