# Compound Scenarios

Compound scenarios are atomic hypothetical overlays over a validated `Dataset`.
They extend the 0.3B single-edge counterfactual without changing R1-R6, the
official engine, or the source records.

```ts
import { createCounterfactualEngine, validateScenario } from "aegis-ps04";

const scenario = validateScenario(dataset, {
  scenarioId: "COMPOUND-001",
  title: "Compound contract and strength assumptions",
  description: "Fixture scenario",
  operations: [
    { type: "OVERRIDE_DEPENDENCY", edgeId: "L030",
      assumptionReason: "Resolve L030 as Hard and Confirmed",
      overrides: { strength: "Hard", evidence: "Confirmed" } },
    { type: "OVERRIDE_DEPENDENCY", edgeId: "L097",
      assumptionReason: "Resolve L097 as Hard and Confirmed",
      overrides: { strength: "Hard", evidence: "Confirmed" } },
    { type: "OVERRIDE_DEPENDENCY", edgeId: "L101",
      assumptionReason: "Remove the L101 contract classification",
      overrides: { contractType: null } },
  ],
});

const result = createCounterfactualEngine(dataset).evaluate("CH009", scenario);
```

## Operations

| Operation | Effect on the cloned overlay |
| --- | --- |
| `OVERRIDE_DEPENDENCY` | Changes only the named `strength`, `evidence`, or `contractType`; omitted fields keep originals. Explicit `contractType: null` keeps the dependency record with no contract. |
| `EXCLUDE_DEPENDENCY` | Removes the whole dependency record from the clone. Other edges and alternate paths remain. |

`contractType: null` is not `EXCLUDE_DEPENDENCY`. A null contract keeps the
relationship declared and traversable, but R2 cannot match an incompatible
change at the first hop, and R3 ignores the contract downstream. Exclusion
removes the relationship itself, so descendants lose that path and may
disappear from the affected set or fall back to another path.

Endpoints are not editable. A scenario cannot invent components, edges, or
telemetry, and it cannot mutate the source `Dataset`.

## Validation and atomicity

`validateScenario(dataset, scenario)` runs before any overlay or analysis. It
rejects:

- unknown edge IDs;
- duplicate operations on the same edge;
- contradictory operations (override plus exclusion);
- empty operation lists, blank IDs/reasons, and invalid enum values;
- unknown fields and malformed operation shapes.

A failure throws `ScenarioValidationError`; no partial overlay, engine result,
or report is produced. Valid operations are sorted by `edgeId`, then operation
type, so input order does not affect the result.

## Ordering and determinism

The official engine still owns analysis. A compound result is:

1. the validated scenario;
2. one cloned overlay with every operation applied;
3. one `createImpactEngine(overlay).analyzeChange(changeId)` call;
4. `compareImpactResults` against the frozen baseline.

Operation order is therefore immaterial. Tests run the same operation set in
forward and reverse order and require deep-equal results. Overlay application
also leaves the source arrays, telemetry, and prior reports untouched.

## Actual execution

All scenarios below use the participant workbook at `CH009`. The baseline is 20
affected components (0 High, 15 Degraded, 5 Uncertain). Results are simulated.

| Scenario | Assumptions | Affected | Risk changes | Added / removed | Observation |
| --- | --- | ---: | --- | --- | --- |
| `COMPOUND-001` | L030 Hard/Confirmed, L097 Hard/Confirmed, L101 contract null | 20 | 4: S018, S052, S058, S059 Uncertain -> Degraded | 0 / 0 | S057 stays Uncertain because L101 still has `Inferred` evidence; a contract removal alone does not promote strength. |
| `COMPOUND-002` | L030 and L097 Hard/Confirmed | 20 | 4, same as COMPOUND-001 | 0 / 0 | The L101 contract operation had no effect on these results, so the two proofs differ only by their scenario fingerprint. |
| `L030-HARD-CONFIRMED` | L030 Hard/Confirmed | 20 | 1: S018 | 0 / 0 | Independent material assumption. |
| `L097-HARD-CONFIRMED` | L097 Hard/Confirmed | 20 | 3: S052, S058, S059 | 0 / 0 | Independent material assumption. |
| `L101-CONTRACT-REMOVED` | L101 contract null | 20 | 0 | 0 / 0 | Downstream contract removal does not change traversal under R3. |
| `L008-CONTRACT-REMOVED` | L008 first-hop contract null | 0 | 0 | 0 / 20 removed | R2 cannot establish first-hop compatibility, so the reachable affected set collapses. |
| `L097-EXCLUDED` | L097 removed | 16 | 0 | 0 / 4 removed | S052, S057, S058, and S059 lose their path; S018 remains Uncertain. |

COMPOUND-001 combines two independently material assumptions: L030 changes one
component and L097 changes three, and the compound changes all four. This is
additive independence, not proof of a correlated failure mode. The synthetic
test suite also contains a two-uncertain-edge series where neither promotion
alone changes the downstream result but both together do; that is a stronger
synergy check and is not a claim about the workbook.

Run a scenario with:

```bash
npm run build
npm run change-proof -- --change CH009 --scenario scenarios/COMPOUND-001.json
```

See [change-proof.md](change-proof.md) for the proof report and fingerprints,
and [counterfactual-analysis.md](counterfactual-analysis.md) for the 0.3B
single-edge contract.
