import { useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "../api.js";
import type { DependencyDetail, ImpactEntry, ImpactPath } from "../types.js";
import { StatusBadge } from "./badges.js";
import { LoadingState } from "./states.js";

interface EvidenceRow {
  edgeId: string;
  detail: DependencyDetail | null;
  error: string | null;
}

/** Loads the original dependency records and telemetry reconciliation status behind one impact path. */
export function EvidencePanel({ entry }: { entry: ImpactEntry | ImpactPath }): ReactNode {
  const [rows, setRows] = useState<readonly EvidenceRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const pairs = new Map<string, { edgeId: string; consumerId: string; providerId: string }>();
    for (let index = 0; index < entry.edgeIds.length; index += 1) {
      const edgeId = entry.edgeIds[index];
      if (edgeId === undefined) continue;
      const consumerId = entry.componentIds[index + 1];
      const providerId = entry.componentIds[index];
      if (consumerId === undefined || providerId === undefined) continue;
      pairs.set(edgeId, { edgeId, consumerId, providerId });
    }
    if (pairs.size === 0) {
      setRows([]);
      return;
    }
    setLoading(true);
    void Promise.all(
      [...pairs.values()].map(async (pair): Promise<EvidenceRow> => {
        try {
          return { edgeId: pair.edgeId, detail: await api.dependencyBetween(pair.consumerId, pair.providerId), error: null };
        } catch (error) {
          return { edgeId: pair.edgeId, detail: null, error: error instanceof ApiError ? error.message : "Lookup failed" };
        }
      }),
    ).then((result) => {
      if (!cancelled) {
        setRows(result);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [entry]);

  if (loading) return <LoadingState label="Loading evidence" />;
  if (rows.length === 0) return <p style={{ color: "var(--ink-muted)", fontSize: 12 }}>This result has no dependency edges in its path.</p>;

  return (
    <div className="stack">
      {rows.map((row) => {
        const relationship = row.detail?.telemetry ?? null;
        const dependency = row.detail?.dependencies.find((item) => item.edge_id === row.edgeId) ?? row.detail?.dependencies[0] ?? null;
        return (
          <div key={row.edgeId} className="op-card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong className="mono">{row.edgeId}</strong>
              {relationship === null
                ? <span className="badge neutral">No telemetry sample</span>
                : <StatusBadge status={relationship.status} />}
            </div>
            {row.error !== null ? (
              <p style={{ color: "var(--high)", fontSize: 12 }}>{row.error}</p>
            ) : (
              <dl className="kv" style={{ marginTop: 8 }}>
                <dt>Original record</dt>
                <dd className="mono">
                  {dependency === null ? "not found" : (
                    dependency.provider_id + " → " + dependency.consumer_id
                    + " · " + (dependency.contract_type ?? "contract unknown")
                    + " · " + (dependency.strength ?? "strength missing")
                    + " · " + (dependency.evidence ?? "evidence missing")
                  )}
                </dd>
                <dt>Observations</dt>
                <dd>
                  {relationship === null ? "none in this sample" : (
                    relationship.observationCount + " observations · "
                    + relationship.totalReportedCalls + " reported calls · "
                    + relationship.statusObservationCounts.OK + " OK / "
                    + relationship.statusObservationCounts.Retry + " Retry / "
                    + relationship.statusObservationCounts.Timeout + " Timeout"
                  )}
                </dd>
                <dt>Latency (ms)</dt>
                <dd>
                  {relationship === null || relationship.latencyMs.median === null
                    ? "n/a"
                    : "median " + relationship.latencyMs.median + " · p95 " + (relationship.latencyMs.p95 ?? "n/a")}
                </dd>
                <dt>Window</dt>
                <dd className="mono">
                  {relationship === null || relationship.firstObservedAt === null
                    ? "n/a"
                    : relationship.firstObservedAt + " → " + (relationship.lastObservedAt ?? "n/a")}
                </dd>
              </dl>
            )}
          </div>
        );
      })}
      <p style={{ color: "var(--ink-muted)", fontSize: 11.5 }}>
        Telemetry observations are sample-bounded evidence. They neither confirm the contractual meaning of a
        dependency nor prove that an unobserved relationship is inactive.
      </p>
    </div>
  );
}
