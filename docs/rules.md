# PS-04 rules as implemented

This is the executable interpretation used by AEGIS CORE 0.2. It follows the
mission rules exactly; where the source text is silent, the choice is stated
explicitly and covered by a test.

## R1 - direction

A dependency row means `provider_id` supplies `consumer_id`. Only the consumer
is exposed when the provider changes. The engine never propagates an impact
backward unless a real dependency edge closes the loop.

Adjacency is keyed by `provider_id`. The changed component is the root of the
traversal; it is not an impact of itself.

## R2 - first hop

The first traversed edge must match the changed contract:

| change_type | required first-hop contract |
| --- | --- |
| `Unavailable` | any, including blank |
| `API incompatible` | `API` |
| `Event incompatible` | `Event` |
| `Auth incompatible` | `Auth` |
| `Schema incompatible` | `Data` |
| `Data incompatible` | `Data` (authorized alias) |

An incompatible change does not cross a blank-contract first hop. After the
first edge, R2 no longer applies.

## R3 - propagation

From hop two onward every dependency is traversable regardless of contract
type, including blank/unknown contracts. There is no contract filter downstream.

Cycles are handled by state expansion. A component is visited at most once per
risk pass in each of two states: `INITIAL` (the root before any edge is taken)
and `DOWNSTREAM` (everything reached, including the root when a cycle returns
to it). This lets a returned root propagate with unrestricted R3 semantics
without revisiting edges forever.

## R4 - edge risk

Classification is ordered. The first matching row wins:

| Order | Condition | Result |
| --- | --- | --- |
| 1 | `strength` missing | `Uncertain` |
| 2 | `evidence` missing | `Uncertain` |
| 3 | `strength = Unknown` | `Uncertain` |
| 4 | `evidence = Inferred` | `Uncertain` |
| 5 | `strength = Hard` and evidence Confirmed/Observed | `High` |
| 6 | `strength = Soft` and evidence Confirmed/Observed | `Degraded` |

Full matrix:

| strength \ evidence | Confirmed | Observed | Inferred | missing |
| --- | --- | --- | --- | --- |
| Hard | High | High | Uncertain | Uncertain |
| Soft | Degraded | Degraded | Uncertain | Uncertain |
| Unknown | Uncertain | Uncertain | Uncertain | Uncertain |
| missing | Uncertain | Uncertain | Uncertain | Uncertain |

Missing is never treated as safe. `Unknown` is never silently promoted.

## R5 - path risk

- Path risk is the weakest edge classification on that path.
- A component's official risk is the strongest path risk among all valid
  paths from the root.
- The winning path is the one with that strongest risk, then the fewest hops,
  then the lexicographically smallest edge-ID sequence.
- The changed component (the root) is always `High` at hop 0, independent of
  any path. It is reported separately and excluded from `impacts`.

This is a widest-path (maximum-bottleneck) problem over three ordered risk
levels. The engine runs three descending BFS passes: `High`, `Degraded`,
`Uncertain`. The first pass that reaches a component fixes its risk, which is
also the strongest reachable path risk. This is why a two-hop all-High route
beats a direct Degraded route, and why a weaker alternative cannot downgrade a
direct High route.

Tie-breaking is deterministic in this order:

1. Highest path risk.
2. Fewest hops.
3. Lexicographically smallest sequence of edge IDs.

Adjacency is sorted by `edge_id` before traversal, so BFS discovery order
realizes the lexicographic tie-break. A component-ID tie-break is unnecessary;
edge IDs are unique within a validated dataset.

## R6 - simulated risk, not an outage prediction

The emitted risk levels are simulated exposure under the declared dependency,
strength, and evidence rules. They are not probabilities and do not predict a
real outage. The result therefore always sets `semantics.outagePrediction` to
`false`; no telemetry, criticality, urgency, or owner data changes that.

The root's always-`High` status is part of R5, not a separate R6 root rule.

## Invariants

- Every affected component appears exactly once.
- `summary.totalAffected === impacts.length`.
- `high + degraded + uncertain === totalAffected`.
- `maxHopCount` is the maximum hop count in `impacts`, or 0 when empty.
- `hopCount === edgeIds.length` and `componentIds.length === hopCount + 1`.
- `pathDependencies[i]` connects `componentIds[i]` to `componentIds[i + 1]`.
- Traversal terminates on every finite validated graph, including self-loops
  and dense cycles.

## Explicit non-rules

Criticality, ownership, urgency, version, and telemetry are validated but do
not change official risk. Telemetry cannot create edges. The engine emits no
probabilities and does not predict outages.
