import type { ReactNode } from "react";
import { downloadFile } from "../api.js";
import type { ChangeProof, ChangeImpactResult, ImpactDelta } from "../types.js";
import { RiskBadge, Tag } from "./badges.js";
import { ImpactSummary } from "./ImpactSummary.js";
import { PathViewer } from "./PathViewer.js";

function DeltaView({ delta }: { delta: ImpactDelta }): ReactNode {
  return (
    <div className="stack">
      <div className="grid cols-2">
        <div className="panel">
          <h3>Before</h3>
          <p className="hint">{delta.before.totalAffected} affected · {delta.before.high} High · {delta.before.degraded} Degraded · {delta.before.uncertain} Uncertain</p>
        </div>
        <div className="panel fade-swap">
          <h3>After</h3>
          <p className="hint">{delta.after.totalAffected} affected · {delta.after.high} High · {delta.after.degraded} Degraded · {delta.after.uncertain} Uncertain</p>
        </div>
      </div>
      <p className="hint">Delta counts: {delta.counts.added} added · {delta.counts.removed} removed · {delta.counts.changedRisk} risk changes · {delta.counts.changedPath} path changes</p>
      {delta.riskChanges.length === 0 ? null : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Component</th><th>Risk before</th><th>Risk after</th></tr></thead>
            <tbody>
              {delta.riskChanges.map((change) => (
                <tr key={change.componentId}>
                  <td className="mono">{change.componentId}</td>
                  <td><RiskBadge risk={change.beforeRisk} /></td>
                  <td><RiskBadge risk={change.afterRisk} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {delta.pathChanges.length === 0 ? null : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Component</th><th>Path before</th><th>Path after</th></tr></thead>
            <tbody>
              {delta.pathChanges.map((change) => (
                <tr key={change.componentId}>
                  <td className="mono">{change.componentId}</td>
                  <td className="mono">{change.beforeEdgeIds.join(" → ") || "—"}</td>
                  <td className="mono">{change.afterEdgeIds.join(" → ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ResultBlock({ title, result }: { title: string; result: ChangeImpactResult }): ReactNode {
  return (
    <div className="stack">
      <h3>{title}</h3>
      <ImpactSummary result={result} />
    </div>
  );
}

/** Renders a real ChangeProof produced by the 0.3C proof engine. Nothing here invents data. */
export function ChangeProofViewer({ proof, markdown }: { proof: ChangeProof; markdown: string }): ReactNode {
  return (
    <div className="stack">
      <div className="row">
        <Tag>{proof.proofType}</Tag>
        <Tag>schema {proof.schemaVersion}</Tag>
        <span className="grow" />
        <button type="button" onClick={() => downloadFile(proof.change.change_id + "-" + proof.proofType.toLowerCase() + ".json", JSON.stringify(proof, null, 2), "application/json")}>
          Download JSON
        </button>
        <button type="button" onClick={() => downloadFile(proof.change.change_id + "-" + proof.proofType.toLowerCase() + ".md", markdown, "text/markdown")}>
          Download Markdown
        </button>
        <button type="button" onClick={() => window.print()}>Print report</button>
      </div>

      <div className="panel">
        <h2>A. Change definition</h2>
        <dl className="kv">
          <dt>Change</dt><dd className="mono">{proof.change.change_id}</dd>
          <dt>Component</dt><dd className="mono">{proof.change.component_id}</dd>
          <dt>Type</dt><dd>{proof.change.change_type}</dd>
          <dt>Urgency</dt><dd>{proof.change.urgency} <span style={{ color: "var(--ink-muted)" }}>(metadata; never a risk input)</span></dd>
          <dt>Description</dt><dd>{proof.change.description}</dd>
        </dl>
      </div>

      <div className="panel">
        <h2>B. Baseline assessment</h2>
        <ResultBlock title="Official engine output on the original dataset" result={proof.baseline} />
      </div>

      {proof.proofType === "HYPOTHETICAL" ? (
        <div className="panel">
          <h2>C. Hypothetical assumptions</h2>
          <div className="notice warn"><strong>HYPOTHETICAL SCENARIO — NOT AN OBSERVED FACT.</strong> These assumptions are not source records.</div>
          {proof.assumptions.map((operation, index) => (
            <div className="op-card" key={operation.edgeId + index} style={{ marginTop: 10 }}>
              <strong className="mono">{operation.edgeId}</strong>{" "}
              <Tag>{operation.type === "EXCLUDE_DEPENDENCY" ? "Dependency excluded" : "Attributes overridden"}</Tag>
              <p className="hint">{operation.assumptionReason}</p>
              {operation.type === "OVERRIDE_DEPENDENCY" ? (
                <p className="mono" style={{ fontSize: 11.5, marginTop: 4 }}>
                  {Object.entries(operation.overrides ?? {}).map(([key, value]) => key + "=" + (value === null ? "null" : String(value))).join(" · ") || "no fields"}
                </p>
              ) : null}
            </div>
          ))}
          {proof.counterfactual === null ? null : (
            <div style={{ marginTop: 14 }}>
              <ResultBlock title="Counterfactual result" result={proof.counterfactual} />
            </div>
          )}
        </div>
      ) : null}

      {proof.delta === null ? null : (
        <div className="panel">
          <h2>D. Impact comparison</h2>
          <DeltaView delta={proof.delta} />
        </div>
      )}

      <div className="panel">
        <h2>E. Evidence provenance</h2>
        <p className="hint">
          {proof.evidence.baselineAffected.length} baseline impacts carry their original dependency records and telemetry status.
          {proof.evidence.uncertainty.relevantCount} of {proof.evidence.uncertainty.totalUncertain} R4-uncertain dependencies are structurally relevant to this change.
        </p>
        <div className="stack" style={{ marginTop: 10 }}>
          {proof.evidence.baselineAffected.slice(0, 8).map((evidence) => (
            <div key={evidence.componentId} className="op-card">
              <div className="row">
                <strong className="mono">{evidence.componentId}</strong>
                <RiskBadge risk={evidence.risk} />
                <span className="hint">{evidence.hopCount} hop(s) · edges {evidence.edgeIds.join(", ") || "—"}</span>
              </div>
              <PathViewer entry={evidence} dependencies={evidence.dependencies} />
            </div>
          ))}
          {proof.evidence.baselineAffected.length > 8 ? (
            <p className="hint">Showing 8 of {proof.evidence.baselineAffected.length} evidence entries. The JSON export contains every entry.</p>
          ) : null}
        </div>
      </div>

      <div className="panel">
        <h2>F. Engineering recommendations</h2>
        <p className="hint">Deterministic advice from the proof engine. Recommendations are not deployment approvals.</p>
        <div style={{ marginTop: 10 }}>
          {proof.recommendations.map((recommendation) => (
            <div className="reco" key={recommendation.recommendationId}>
              <div className="row">
                <Tag>{recommendation.priority}</Tag>
                <strong>{recommendation.category}</strong>
              </div>
              <p style={{ marginTop: 4 }}>{recommendation.rationale}</p>
              <div className="reco-meta">
                {recommendation.recommendationId}
                {recommendation.componentIds.length > 0 ? " · components " + recommendation.componentIds.join(", ") : ""}
                {recommendation.edgeIds.length > 0 ? " · edges " + recommendation.edgeIds.join(", ") : ""}
                {recommendation.evidenceIds.length > 0 ? " · evidence " + recommendation.evidenceIds.join(", ") : ""}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <h2>G. Reproducibility</h2>
        <p className="hint">SHA-256 fingerprints of canonical JSON. They support artifact integrity and reproducibility; they are not an external cryptographic attestation.</p>
        <dl className="kv" style={{ marginTop: 8 }}>
          <dt>Dataset</dt><dd className="fingerprint">{proof.provenance.datasetFingerprint}</dd>
          <dt>Rules</dt><dd className="fingerprint">{proof.provenance.rulesFingerprint}</dd>
          <dt>Scenario</dt><dd className="fingerprint">{proof.provenance.scenarioFingerprint ?? "not applicable (baseline proof)"}</dd>
          <dt>Analysis</dt><dd className="fingerprint">{proof.provenance.analysisFingerprint}</dd>
        </dl>
      </div>

      <div className="panel">
        <h2>H. Limitations</h2>
        <ul style={{ margin: "8px 0 0 18px", padding: 0, color: "var(--ink-soft)" }}>
          {proof.limitations.map((limitation) => <li key={limitation} style={{ marginBottom: 4 }}>{limitation}</li>)}
        </ul>
        <div className="notice warn" style={{ marginTop: 12 }}>
          Simulated risk exposure under the supplied dataset and rules. Not a real-world outage prediction,
          not a guarantee of safety, and not an automatic deployment approval.
        </div>
      </div>
    </div>
  );
}
