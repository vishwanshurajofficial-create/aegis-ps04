import { useCallback, useState, type ReactNode } from "react";
import { api } from "../api.js";
import { useWorkspace } from "../data.js";
import { ScenarioBuilder } from "../components/ScenarioBuilder.js";
import { ChangeProofViewer } from "../components/ChangeProofViewer.js";
import { Tag } from "../components/badges.js";
import { LoadingState, ErrorState, EmptyState } from "../components/states.js";
import type { ChangeProof, CounterfactualScenario } from "../types.js";

function emptyScenario(): CounterfactualScenario {
  return { scenarioId: "PROOF-SCENARIO-001", title: "Hypothetical proof assumptions", description: "", operations: [] };
}

export function ChangeProofStudio({
  selectedChangeId,
  onSelectChange,
}: {
  selectedChangeId: string | null;
  onSelectChange: (changeId: string | null) => void;
}): ReactNode {
  const workspace = useWorkspace();
  const [scenario, setScenario] = useState<CounterfactualScenario>(emptyScenario);
  const [useScenario, setUseScenario] = useState(false);
  const [bundle, setBundle] = useState<{ proof: ChangeProof; markdown: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(() => {
    if (selectedChangeId === null) return;
    setGenerating(true);
    setError(null);
    void api.generateProof(selectedChangeId, useScenario && scenario.operations.length > 0 ? scenario : undefined)
      .then(setBundle)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Proof generation failed"))
      .finally(() => setGenerating(false));
  }, [selectedChangeId, useScenario, scenario]);

  return (
    <div className="stack">
      <div className="panel">
        <h2>Change Proof Studio</h2>
        <p className="hint">
          Generates a reproducible engineering assessment with the real 0.3C proof engine: evidence provenance,
          deterministic recommendations and SHA-256 fingerprints of canonical JSON. Every report on this page comes
          from the proof generator — nothing is fabricated in the UI.
        </p>
        <div className="toolbar">
          <select
            aria-label="Select change for proof"
            value={selectedChangeId ?? ""}
            onChange={(event) => onSelectChange(event.target.value === "" ? null : event.target.value)}
            style={{ minWidth: 320 }}
          >
            <option value="">Select a change…</option>
            {workspace.changes.map((change) => (
              <option key={change.change_id} value={change.change_id}>
                {change.change_id} · {change.component_id} · {change.change_type}
              </option>
            ))}
          </select>
          <label className="row" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={useScenario}
              onChange={(event) => setUseScenario(event.target.checked)}
            />
            Include hypothetical assumptions (compound proof)
          </label>
          <button type="button" className="primary" disabled={selectedChangeId === null || generating} onClick={generate}>
            {generating ? "Generating…" : "Generate Change Proof"}
          </button>
        </div>
        <div className="row">
          <Tag>{useScenario ? "HYPOTHETICAL proof" : "BASELINE proof"}</Tag>
          <span className="hint">
            A baseline proof reports the official result only. A hypothetical proof carries its complete assumption set and is labelled HYPOTHETICAL throughout.
          </span>
        </div>
      </div>

      {useScenario ? (
        <div className="panel">
          <h2>Hypothetical assumptions</h2>
          <div style={{ marginTop: 12 }}>
            <ScenarioBuilder
              dependencies={workspace.dependencies}
              scenario={scenario}
              onChange={setScenario}
              onEvaluate={generate}
              onReset={() => setScenario(emptyScenario())}
              evaluating={generating}
            />
          </div>
        </div>
      ) : null}

      {error !== null ? <ErrorState message={error} /> : null}
      {generating ? <LoadingState label="Generating proof" /> : null}
      {bundle === null && !generating ? (
        <EmptyState title="No proof generated yet">
          Select a change and generate a proof. The document covers the change definition, baseline assessment,
          assumptions, impact comparison, evidence provenance, recommendations, reproducibility fingerprints and
          explicit limitations.
        </EmptyState>
      ) : null}

      {bundle !== null && !generating ? (
        <div className="fade-swap">
          <ChangeProofViewer proof={bundle.proof} markdown={bundle.markdown} />
        </div>
      ) : null}
    </div>
  );
}
