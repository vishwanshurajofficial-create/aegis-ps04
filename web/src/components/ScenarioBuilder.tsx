import { useState, type ReactNode } from "react";
import { downloadFile } from "../api.js";
import type { CounterfactualScenario, Dependency, ScenarioOperation } from "../types.js";

interface ScenarioBuilderProps {
  dependencies: readonly Dependency[];
  scenario: CounterfactualScenario;
  onChange: (scenario: CounterfactualScenario) => void;
  onEvaluate: () => void;
  onReset: () => void;
  evaluating: boolean;
}

type OverrideChoice = "preserve" | "set" | "null";
type OverrideFieldsShape = { strength?: string | null; evidence?: string | null; contractType?: string | null };

const STRENGTHS = ["Hard", "Soft", "Unknown"] as const;
const EVIDENCES = ["Confirmed", "Observed", "Inferred"] as const;
const CONTRACTS = ["API", "Data", "Event", "Auth"] as const;

function edgeLabel(dependency: Dependency): string {
  return dependency.edge_id + " · " + dependency.provider_id + " → " + dependency.consumer_id
    + " · " + (dependency.contract_type ?? "contract unknown") + " / " + (dependency.strength ?? "strength missing") + " / " + (dependency.evidence ?? "evidence missing");
}

/** Interactive compound-scenario builder. `contractType: null` keeps the edge and drops its
 *  known contract classification; `EXCLUDE_DEPENDENCY` removes the whole edge from the overlay. */
export function ScenarioBuilder({ dependencies, scenario, onChange, onEvaluate, onReset, evaluating }: ScenarioBuilderProps): ReactNode {
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  function replaceOperation(index: number, next: ScenarioOperation): void {
    onChange({
      ...scenario,
      operations: scenario.operations.map((operation, position) => (position === index ? next : operation)),
    });
  }

  function addOperation(type: ScenarioOperation["type"]): void {
    const firstEdge = dependencies[0];
    const operation: ScenarioOperation = type === "EXCLUDE_DEPENDENCY"
      ? { type, edgeId: firstEdge?.edge_id ?? "", assumptionReason: "" }
      : { type, edgeId: firstEdge?.edge_id ?? "", assumptionReason: "", overrides: {} };
    onChange({ ...scenario, operations: [...scenario.operations, operation] });
  }

  function importJson(): void {
    try {
      const parsed = JSON.parse(importText) as CounterfactualScenario;
      if (typeof parsed.scenarioId !== "string" || !Array.isArray(parsed.operations)) {
        throw new Error("shape");
      }
      setImportError(null);
      onChange(parsed);
    } catch {
      setImportError("That JSON is not a scenario. Expected scenarioId, title, description and an operations array.");
    }
  }

  return (
    <div className="stack">
      <div className="form-grid">
        <label className="form-field">
          Scenario ID
          <input value={scenario.scenarioId} onChange={(event) => onChange({ ...scenario, scenarioId: event.target.value })} />
        </label>
        <label className="form-field">
          Title
          <input value={scenario.title} onChange={(event) => onChange({ ...scenario, title: event.target.value })} />
        </label>
        <label className="form-field" style={{ gridColumn: "1 / -1" }}>
          Description
          <input value={scenario.description} onChange={(event) => onChange({ ...scenario, description: event.target.value })} />
        </label>
      </div>

      {scenario.operations.map((operation, index) => {
        const op = operation;
        return (
          <div className="op-card" key={index}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>Assumption {index + 1}</strong>
              <button
                type="button"
                className="subtle"
                onClick={() => onChange({ ...scenario, operations: scenario.operations.filter((_, position) => position !== index) })}
              >
                Remove
              </button>
            </div>
            <div className="form-grid" style={{ marginTop: 8 }}>
              <label className="form-field">
                Operation
                <select
                  value={op.type}
                  onChange={(event) => {
                    const type = event.target.value as ScenarioOperation["type"];
                    replaceOperation(index, type === "EXCLUDE_DEPENDENCY"
                      ? { type, edgeId: op.edgeId, assumptionReason: op.assumptionReason }
                      : {
                          type,
                          edgeId: op.edgeId,
                          assumptionReason: op.assumptionReason,
                          overrides: op.type === "OVERRIDE_DEPENDENCY" ? (op.overrides ?? {}) : {},
                        });
                  }}
                >
                  <option value="OVERRIDE_DEPENDENCY">Override dependency attributes</option>
                  <option value="EXCLUDE_DEPENDENCY">Exclude whole dependency</option>
                </select>
              </label>
              <label className="form-field">
                Dependency edge
                <select
                  value={op.edgeId}
                  onChange={(event) => replaceOperation(index, { ...op, edgeId: event.target.value })}
                >
                  {dependencies.map((dependency) => (
                    <option key={dependency.edge_id} value={dependency.edge_id}>{edgeLabel(dependency)}</option>
                  ))}
                </select>
              </label>
              <label className="form-field" style={{ gridColumn: "1 / -1" }}>
                Assumption reason
                <input
                  value={op.assumptionReason}
                  placeholder="Why this hypothetical assumption is being tested"
                  onChange={(event) => replaceOperation(index, { ...op, assumptionReason: event.target.value })}
                />
              </label>
            </div>
            {op.type === "OVERRIDE_DEPENDENCY" ? (
              <OverrideFields
                operation={op}
                onChange={(overrides) => replaceOperation(index, { ...op, overrides })}
              />
            ) : (
              <p className="hint" style={{ marginTop: 8 }}>
                This removes the whole relationship from the hypothetical graph only. The original record is never deleted.
              </p>
            )}
          </div>
        );
      })}

      <div className="row">
        <button type="button" onClick={() => addOperation("OVERRIDE_DEPENDENCY")}>Add override</button>
        <button type="button" onClick={() => addOperation("EXCLUDE_DEPENDENCY")}>Add exclusion</button>
        <span className="grow" />
        <button
          type="button"
          className="primary"
          onClick={onEvaluate}
          disabled={evaluating || scenario.operations.length === 0}
        >
          {evaluating ? "Evaluating…" : "Evaluate scenario"}
        </button>
        <button type="button" className="subtle" onClick={onReset}>Reset</button>
        <button
          type="button"
          className="subtle"
          onClick={() => downloadFile(scenario.scenarioId + ".json", JSON.stringify(scenario, null, 2), "application/json")}
        >
          Export JSON
        </button>
      </div>

      <details>
        <summary style={{ cursor: "pointer", color: "var(--ink-soft)" }}>Import scenario JSON</summary>
        <div className="stack" style={{ marginTop: 8 }}>
          <textarea
            rows={5}
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            placeholder='{"scenarioId": "...", "title": "...", "description": "...", "operations": [...]}'
            aria-label="Scenario JSON"
          />
          <div className="row">
            <button type="button" onClick={importJson}>Load JSON</button>
            {importError === null ? null : <span style={{ color: "var(--high)", fontSize: 12 }}>{importError}</span>}
          </div>
        </div>
      </details>
    </div>
  );
}

function OverrideFields({
  operation,
  onChange,
}: {
  operation: Extract<ScenarioOperation, { type: "OVERRIDE_DEPENDENCY" }>;
  onChange: (overrides: OverrideFieldsShape) => void;
}): ReactNode {
  const overrides = operation.overrides ?? {};

  function choiceOf(field: keyof OverrideFieldsShape): OverrideChoice {
    const value = overrides[field];
    if (value === undefined) return "preserve";
    return value === null ? "null" : "set";
  }

  function setChoice(field: keyof OverrideFieldsShape, choice: OverrideChoice, value: string): void {
    const next: OverrideFieldsShape = { ...overrides };
    if (choice === "preserve") delete next[field];
    else if (choice === "null") next[field] = null;
    else next[field] = value;
    onChange(next);
  }

  return (
    <div className="form-grid" style={{ marginTop: 8 }}>
      {([
        { field: "strength" as const, label: "Strength", options: STRENGTHS },
        { field: "evidence" as const, label: "Evidence", options: EVIDENCES },
        { field: "contractType" as const, label: "Contract type", options: CONTRACTS },
      ]).map((spec) => {
        const choice = choiceOf(spec.field);
        const current = overrides[spec.field];
        return (
          <div className="form-field" key={spec.field}>
            <span style={{ color: "var(--ink-soft)", fontSize: 12 }}>{spec.label}</span>
            <select
              value={choice}
              aria-label={spec.label + " override mode"}
              onChange={(event) => {
                const mode = event.target.value as OverrideChoice;
                const fallback = typeof current === "string" ? current : spec.options[0] ?? "";
                setChoice(spec.field, mode, fallback);
              }}
            >
              <option value="preserve">Preserve original value</option>
              <option value="set">Set hypothetical value</option>
              <option value="null">Simulate missing value (null)</option>
            </select>
            {choice === "set" ? (
              <select
                value={typeof current === "string" ? current : ""}
                aria-label={spec.label + " hypothetical value"}
                onChange={(event) => setChoice(spec.field, "set", event.target.value)}
              >
                {spec.options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
