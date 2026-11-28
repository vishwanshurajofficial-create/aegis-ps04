// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState, type ReactNode } from "react";
import { ScenarioBuilder } from "./components/ScenarioBuilder.js";
import type { CounterfactualScenario, Dependency } from "./types.js";

const dependencies: readonly Dependency[] = [
  { edge_id: "L001", consumer_id: "S002", provider_id: "S001", contract_type: "API", strength: "Hard", evidence: "Confirmed" },
  { edge_id: "L002", consumer_id: "S003", provider_id: "S002", contract_type: "Event", strength: null, evidence: null },
];

afterEach(() => {
  cleanup();
});

function setup(scenario?: CounterfactualScenario) {
  const initial: CounterfactualScenario = scenario ?? {
    scenarioId: "SC-1",
    title: "Test scenario",
    description: "Fixture",
    operations: [],
  };
  const onChange = vi.fn();
  const onEvaluate = vi.fn();
  const onReset = vi.fn();

  function Harness(): ReactNode {
    const [state, setState] = useState(initial);
    return (
      <ScenarioBuilder
        dependencies={dependencies}
        scenario={state}
        onChange={(next) => {
          setState(next);
          onChange(next);
        }}
        onEvaluate={onEvaluate}
        onReset={onReset}
        evaluating={false}
      />
    );
  }

  const view = render(<Harness />);
  return { ...view, onChange, onEvaluate, onReset };
}

describe("scenario builder", () => {
  it("adds independent override and exclusion operations", () => {
    const { onChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Add override" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    let operations = (onChange.mock.calls[0]?.[0] as CounterfactualScenario).operations;
    expect(operations).toHaveLength(1);
    expect(operations[0]?.type).toBe("OVERRIDE_DEPENDENCY");

    fireEvent.click(screen.getByRole("button", { name: "Add exclusion" }));
    operations = (onChange.mock.calls[1]?.[0] as CounterfactualScenario).operations;
    expect(operations.map((operation) => operation.type)).toEqual(["OVERRIDE_DEPENDENCY", "EXCLUDE_DEPENDENCY"]);
  });

  it("distinguishes contract-type null semantics from whole-edge exclusion in the UI", () => {
    const scenario: CounterfactualScenario = {
      scenarioId: "SC-2",
      title: "t",
      description: "d",
      operations: [
        { type: "OVERRIDE_DEPENDENCY", edgeId: "L001", assumptionReason: "drop the contract label", overrides: { contractType: null } },
        { type: "EXCLUDE_DEPENDENCY", edgeId: "L002", assumptionReason: "drop the whole edge" },
      ],
    };
    setup(scenario);
    // The null option exists per override field; exactly one field is set to explicit null here.
    expect(screen.getAllByText(/Simulate missing value \(null\)/).length).toBeGreaterThan(0);
    expect(screen.getByText(/removes the whole relationship from the hypothetical graph only/)).toBeTruthy();
    expect(screen.getByText(/The original record is never deleted/)).toBeTruthy();
  });

  it("supports partial overrides with explicit preserve / set / null modes", () => {
    const scenario: CounterfactualScenario = {
      scenarioId: "SC-3",
      title: "t",
      description: "d",
      operations: [
        { type: "OVERRIDE_DEPENDENCY", edgeId: "L002", assumptionReason: "partial", overrides: { strength: "Hard" } },
      ],
    };
    const { onChange } = setup(scenario);
    const mode = screen.getByLabelText("Evidence override mode");
    fireEvent.change(mode, { target: { value: "null" } });
    const next = (onChange.mock.calls[0]?.[0] as CounterfactualScenario).operations[0];
    expect(next).toMatchObject({ type: "OVERRIDE_DEPENDENCY", overrides: { strength: "Hard", evidence: null } });
  });

  it("removes an operation before evaluation and blocks evaluation when empty", () => {
    const scenario: CounterfactualScenario = {
      scenarioId: "SC-4",
      title: "t",
      description: "d",
      operations: [{ type: "EXCLUDE_DEPENDENCY", edgeId: "L001", assumptionReason: "test" }],
    };
    const { onChange, onEvaluate } = setup(scenario);
    expect((screen.getByRole("button", { name: "Evaluate scenario" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect((onChange.mock.calls[0]?.[0] as CounterfactualScenario).operations).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Evaluate scenario" }));
    expect(onEvaluate).not.toHaveBeenCalled();
  });

  it("rejects malformed imported scenario JSON with an actionable message", () => {
    setup();
    fireEvent.click(screen.getByText("Import scenario JSON"));
    fireEvent.change(screen.getByLabelText("Scenario JSON"), { target: { value: "{not json" } });
    fireEvent.click(screen.getByRole("button", { name: "Load JSON" }));
    expect(screen.getByText(/is not a scenario/)).toBeTruthy();
  });
});
