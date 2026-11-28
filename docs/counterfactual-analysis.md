# Counterfactual analysis

AEGIS INTELLIGENCE 0.3B evaluates an explicit hypothetical change to dependency
facts in an isolated overlay. A counterfactual result is always labeled
`HYPOTHETICAL`; it never becomes a dataset fact, never changes the official
benchmark, and never edits the original dependency array.

## Public API

```ts
import { createCounterfactualEngine } from "aegis-ps04";

const result = createCounterfactualEngine(dataset).evaluate("CH009", scenario);
```

Related pure functions:

```ts
applyScenarioOverlay(dataset, scenario);   // cloned Dataset for one scenario
compareImpactResults(baseline, scenario);  // deterministic ImpactDelta
validateScenario(dataset, input);          // Zod + graph checks
```

## Scenario file

```json
{
  "scenarioId": "L097-HARD-CONFIRMED",
  "title": "Resolve L097 as Hard and Confirmed",
  "description": "Hypothetical single-edge promotion selected from the actual CH009 uncertainty frontier.",
  "operations": [
    {
      "type": "OVERRIDE_DEPENDENCY",
      "edgeId": "L097",
      "assumptionReason": "Hypothetically resolve this dependency as Hard and Confirmed",
      "overrides": { "strength": "Hard", "evidence": "Confirmed" }
    }
  ]
}
```

`scenarioId`, `title`, `description`, and `assumptionReason` are non-blank
trimmed strings. The scenario must contain at least one operation. Operations are
independent and may address each edge only once. Unknown edges, duplicate or
contradictory operations, invalid enum values, wrong types, and endpoint fields
are rejected before analysis. Endpoints cannot be reassigned by a scenario.

## Operations

### `OVERRIDE_DEPENDENCY`

Changes only the named fields of one dependency:

| Field | Allowed values | Omitted | Explicit `null` |
| --- | --- | --- | --- |
| `strength` | `Hard`, `Soft`, `Unknown`, `null` | preserve original | simulate missing/unknown strength |
| `evidence` | `Confirmed`, `Observed`, `Inferred`, `null` | preserve original | simulate missing evidence |
| `contractType` | `API`, `Data`, `Event`, `Auth`, `null` | preserve original | simulate no recorded contract |

At least one override field is required. `null` is not JSON `undefined`; it
deliberately removes the field value for the scenario, so `classifyEdgeRisk`
can produce `Uncertain` through the missing-value path. Omitted fields keep the
original values exactly.

### `EXCLUDE_DEPENDENCY`

Removes one edge from the overlay only. This models "assume this recorded
dependency does not exist" for the scenario. The original dataset, graph,
official baseline, and telemetry are unchanged.

## Overlay and comparison

`applyScenarioOverlay` clones every component, dependency, change, rule, and
telemetry observation, then applies sorted operations to the cloned dependency
array. The returned `Dataset` is suitable for a fresh `createImpactEngine`.
No object from the source dataset is mutated.

`compareImpactResults` compares non-root impacts by component ID and reports:

- `added` and `removed` impacts;
- `riskChanges`;
- `pathChanges` (edge IDs or component paths differ);
- before/after affected counts by risk and maximum hop count;
- `counts`, `affectedSetChanged`, `anyRiskChanged`, and `anyPathChanged`.

The root is High in both analyses and is never counted as a changed component.
All arrays are sorted by component ID. The same inputs produce byte-identical
JSON.

## Actual participant scenarios

Commands:

```bash
npm run counterfactual -- /path/to/PS04_Before_It_Breaks.xlsx \
  --change CH009 --scenario scenarios/L097-hard-confirmed.json

npm run counterfactual -- /path/to/PS04_Before_It_Breaks.xlsx \
  --change CH009 --scenario scenarios/L017-hard-confirmed-no-change.json
```

### `L097-HARD-CONFIRMED`

`L097` is `S017 -> S052` with contract `API`, strength `Unknown`, evidence
`Confirmed`. Promoting only that edge to `Hard` and `Confirmed` leaves the
affected set at 20 but changes three consumer risks:

| Component | Before | After |
| --- | --- | --- |
| `S052` | `Uncertain` | `Degraded` |
| `S058` | `Uncertain` | `Degraded` |
| `S059` | `Uncertain` | `Degraded` |

Counts: 0 added, 0 removed, 3 changed risk, 0 changed path. The result is
`HYPOTHETICAL`; the source dataset still has `L097` as `Unknown`/`Confirmed`.

### `L017-HARD-CONFIRMED-NO-CHANGE`

`L017` is `S017 -> S011` with evidence `Inferred`. Promoting only that edge
produces 0 added, 0 removed, 0 changed risk, and 0 changed path. The affected
set remains 20. The edge is structurally relevant, but the selected best result
is unchanged; this is a no-difference scenario, not a claim that the edge is
unreachable.

Artifacts:

- `reports/counterfactual/L097-HARD-CONFIRMED.json` and `.md`;
- `reports/counterfactual/L017-HARD-CONFIRMED-NO-CHANGE.json` and `.md`;
- matching `-runtime.json` files with observed timing/memory only.

## CLI and filenames

```bash
npm run counterfactual -- <workbook.xlsx> --change <CHANGE_ID> --scenario <scenario.json>
```

The report filename is the sanitized `scenarioId`. Characters outside
`A-Za-z0-9._-` become `_`; an empty result falls back to `report`. The JSON
report contains no timestamps or random IDs. Runtime belongs only in the separate
`-runtime.json` file.

## Guarantees

- The scenario is validated before the baseline analysis runs.
- The original dataset is never mutated; a failed evaluation also leaves it
  untouched.
- The official benchmark engine remains the only oracle for the baseline and the
  overlay result.
- Telemetry and R4 facts are never rewritten to make a scenario pass.
- Every result carries `classification: "HYPOTHETICAL"` and false disclaimers
  for facts, telemetry-established dependencies, and outage prediction.

## Limitations

- A scenario tests stated assumptions; it does not establish that those
  assumptions are true.
- One scenario can change several edges, but it still cannot model timing,
  traffic volume, or independent failures.
- Excluding a dependency removes it from traversal only; it does not prove the
  real dependency is absent.
- Counterfactual deltas are simulated risk evidence, not approval for a
  production change.
- No jury-only validation workbook was read or used.
