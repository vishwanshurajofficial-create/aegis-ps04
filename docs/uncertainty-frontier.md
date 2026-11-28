# Uncertainty frontier

AEGIS INTELLIGENCE 0.3B answers a narrower question than the official impact
engine: **which uncertain dependencies are worth investigating for this change,
and how would resolving one dependency change the selected best result?**

The frontier does not replace `analyzeChange`. It calls the same official engine
for the baseline and for every isolated promotion scenario.

## Three separate uncertainty concepts

| Concept | Source | What it means | Can it change official risk? |
| --- | --- | --- | --- |
| R4 uncertainty | dependency strength/evidence | The edge itself is `Uncertain` under R4. | It already defines the baseline edge risk. |
| Telemetry coverage | declared and observed directed pairs | The supplied sample does or does not contain observations for the pair. | **No.** It is context only. |
| Counterfactual assumption | scenario operation | A hypothetical value used only in an isolated overlay. | **No.** It never mutates the dataset. |

An observed pair is evidence of interaction, not proof of a contractual
dependency. A declared pair with no observation is a sample gap, not a dead
dependency. Neither statement overrides R4.

## Public API

```ts
import { createUncertaintyFrontier } from "aegis-ps04";

const report = createUncertaintyFrontier(dataset).analyzeChange("CH009");
```

`analyzeUncertaintyFrontier(dataset, changeId)` is the direct function behind
the factory. The dataset must already be validated. An unknown change fails with
the official `UNKNOWN_CHANGE` error.

## Method

1. Run the official baseline once with
   `createImpactEngine(dataset).analyzeChange(changeId)`.
2. Select every dependency that `classifyEdgeRisk` classifies as `Uncertain`;
   sort them by `edge_id`.
3. Compute structural reachability from the change root with the engine's
   state-expanded traversal. `INITIAL` uses the R2 first-hop contract check;
   `DOWNSTREAM` uses unrestricted R3 propagation.
4. Mark an uncertain edge relevant when at least one expanded state for its
   provider is reachable under those rules. Relevance is structural; it is not
   limited to edges that alter the selected best result, because a stronger
   alternative path can dominate an edge that is still relevant to investigate.
5. For each relevant edge, evaluate one independent scenario that overrides
   only that edge to `Hard` and `Confirmed`. Never promote all uncertain edges
   together.
6. Compare non-root impacts with `compareImpactResults` and assign an outcome.
7. Sort by outcome priority, then descending difference count, then `edge_id`.

Promotion is exactly:

```json
{
  "type": "OVERRIDE_DEPENDENCY",
  "edgeId": "L097",
  "assumptionReason": "Hypothetically resolve this dependency as Hard and Confirmed",
  "overrides": { "strength": "Hard", "evidence": "Confirmed" }
}
```

Endpoints, contract type, and every other dependency remain unchanged.

## Outcomes

| Outcome | Meaning |
| --- | --- |
| `CHANGES_AFFECTED_SET` | The set of affected non-root components changes. |
| `CHANGES_RISK` | The affected set is unchanged but at least one component risk changes. |
| `CHANGES_PATH` | Risk and affected set are unchanged but the selected best path changes. |
| `NO_CHANGE_TO_BEST_RESULT` | The edge is structurally relevant, but the selected best result is unchanged. A stronger alternative already dominates it. |
| `NOT_RELEVANT` | The provider is not reachable for this change, or the first hop fails R2. No promotion scenario is run. |

`NO_CHANGE_TO_BEST_RESULT` is not the same as unreachable. It is an explicit
finding that promotion did not alter the best selected result.

## Included context

Every frontier entry includes:

- the original dependency record and its exact uncertainty reasons
  (`MISSING_STRENGTH`, `MISSING_EVIDENCE`, `UNKNOWN_STRENGTH`,
  `INFERRED_EVIDENCE`);
- `officialRisk: "Uncertain"`;
- telemetry context: found status, `DECLARED_AND_OBSERVED` /
  `DECLARED_NOT_OBSERVED_IN_SAMPLE`, observation count, reported calls, and
  latency aggregate;
- structural relevance;
- the independent promotion scenario, when relevant;
- the counterfactual result, delta, outcome, and difference count.

The result also carries explicit disclaimers: hypotheses are not facts,
telemetry does not establish dependency, and the report is not an outage
prediction.

## Actual participant run

Command:

```bash
npm run uncertainty:frontier -- /path/to/PS04_Before_It_Breaks.xlsx --change CH009
```

`CH009` is `S006:Event incompatible`. The official baseline has 20 affected
consumers: 0 High, 15 Degraded, and 5 Uncertain, with maximum hop count 5.

The dataset has 33 R4-uncertain dependencies. 6 are structurally relevant to
`CH009`; 4 change the best result and 2 do not:

| Edge | Direction | Reason | Telemetry | Obs. | Outcome | Differences |
| --- | --- | --- | --- | ---: | --- | ---: |
| `L097` | `S017 -> S052` | `UNKNOWN_STRENGTH` | `DECLARED_AND_OBSERVED` | 6 | `CHANGES_RISK` | 3 |
| `L030` | `S017 -> S018` | `INFERRED_EVIDENCE` | `DECLARED_AND_OBSERVED` | 6 | `CHANGES_RISK` | 1 |
| `L079` | `S012 -> S042` | `UNKNOWN_STRENGTH` | `DECLARED_AND_OBSERVED` | 3 | `CHANGES_PATH` | 1 |
| `L090` | `S027 -> S049` | `UNKNOWN_STRENGTH` | `DECLARED_AND_OBSERVED` | 6 | `CHANGES_PATH` | 1 |
| `L017` | `S017 -> S011` | `INFERRED_EVIDENCE` | `DECLARED_AND_OBSERVED` | 6 | `NO_CHANGE_TO_BEST_RESULT` | 0 |
| `L101` | `S052 -> S057` | `INFERRED_EVIDENCE` | `DECLARED_AND_OBSERVED` | 6 | `NO_CHANGE_TO_BEST_RESULT` | 0 |

All six relevant pairs happen to be observed in this telemetry sample. That is
a property of the sample, not a reason to trust or distrust the edges. The other
27 uncertain dependencies are outside the reachable region or fail the first-hop
contract check, so they are `NOT_RELEVANT` for this change.

Actual artifacts:

- `reports/uncertainty/CH009.json` - deterministic full result;
- `reports/uncertainty/CH009.md` - human-readable frontier;
- `reports/uncertainty/CH009-runtime.json` - observed timing/memory only.

## Isolation and determinism

The analysis never mutates the dataset, dependency records, telemetry, graph, or
baseline result. Every promotion builds a cloned overlay and a separate engine.
No clock, random ID, network, or environment value enters the deterministic
JSON or Markdown. The runtime file is separate and is not report content.

## Limitations

- The frontier is an investigation aid, not a failure probability or a ranking
  of production likelihood.
- Structural relevance does not prove that resolving an edge would be possible
  or safe.
- A single-edge promotion cannot model correlated assumptions or simultaneous
  changes.
- R4 facts, telemetry coverage, and hypothetical assumptions remain separate;
  combining them into one confidence score would be misleading.
- The participant workbook and telemetry are synthetic and bounded. No
  jury-only validation data was read or used.
