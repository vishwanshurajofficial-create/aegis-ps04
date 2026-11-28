import type { ReactNode } from "react";
import type { Dependency, ImpactEntry, ImpactPath } from "../types.js";

interface PathViewerProps {
  entry: ImpactEntry | ImpactPath;
  dependencies?: readonly Dependency[] | undefined;
}

export function PathViewer({ entry, dependencies }: PathViewerProps): ReactNode {
  const edges = "pathDependencies" in entry ? entry.pathDependencies : (dependencies ?? []);
  return (
    <div className="stack">
      <div className="path-chain" aria-label={"Dependency path to " + entry.componentId}>
        {entry.componentIds.map((componentId, index) => (
          <span key={componentId + index} style={{ display: "contents" }}>
            {index > 0 ? <span className="arrow" aria-hidden="true">→</span> : null}
            <span className="hop">{componentId}</span>
          </span>
        ))}
      </div>
      {entry.edgeIds.length === 0 ? (
        <p style={{ color: "var(--ink-muted)", fontSize: 12 }}>Direct root entry; no dependency edges.</p>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Edge</th>
                <th>Provider</th>
                <th>Consumer</th>
                <th>Contract</th>
                <th>Strength</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {entry.edgeIds.map((edgeId, index) => {
                const dependency = edges.find((item) => item.edge_id === edgeId);
                return (
                  <tr key={edgeId}>
                    <td className="mono">{edgeId}</td>
                    <td className="mono">{dependency?.provider_id ?? entry.componentIds[index] ?? "?"}</td>
                    <td className="mono">{dependency?.consumer_id ?? entry.componentIds[index + 1] ?? "?"}</td>
                    <td>{dependency?.contract_type ?? <span title="Unknown contract type">unknown</span>}</td>
                    <td>{dependency?.strength ?? "missing"}</td>
                    <td>{dependency?.evidence ?? "missing"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
