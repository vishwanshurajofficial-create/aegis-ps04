# Architecture

## Pipeline

```text
XLSX file
  -> readWorkbook / readParticipantWorkbook (sheet, header, type, blank checks)
  -> validateDataset (Zod + integrity)
  -> buildGraph (provider-keyed adjacency, edge-ID sort)
  -> normalizeChange (change type -> first-hop contract)
  -> analyzeNormalized (3 descending risk passes)
  -> classify + reconstruct path + build result
  -> buildPracticeReport (deterministic totals, cycles, report JSON)

Separate intelligence path (read-only over the same Dataset):
  -> reconcileTelemetry (declared/observed directed pair reconciliation)
  -> buildTelemetryReconciliationReport (deterministic JSON)
  -> renderTelemetryMarkdown (evidence report)
```

The public surface is deliberately small:

```ts
validateDataset(input: unknown): Dataset
readWorkbook(path: string): { dataset: Dataset; rowCounts: Record<DataSheet, number> }
readParticipantWorkbook(path: string): Dataset
createImpactEngine(dataset: Dataset): ImpactEngine
engine.analyzeChange(changeId: string): ChangeImpactResult
buildPracticeReport(dataset: Dataset, results: ChangeImpactResult[]): PracticeReport
reconcileTelemetry(dataset: Dataset): TelemetryReconciliationReport
createTelemetryExplorer(dataset: Dataset): TelemetryExplorer
renderTelemetryMarkdown(report, dataset): string
```

`createImpactEngine` fails fast on an unknown change and defends against a
forged dataset whose change references a missing component.

## Modules

| Path | Responsibility |
| --- | --- |
| `src/domain/types.ts` | field vocabulary, record and result types |
| `src/domain/risk.ts` | risk levels, rank, descending order |
| `src/domain/change-types.ts` | change type -> contract mapping, eligibility |
| `src/domain/errors.ts` | `AegisError` and stable error codes |
| `src/validation/schemas.ts` | record schemas, blank normalization, IST timestamps |
| `src/validation/rules.ts` | duplicate/missing R1-R6 checks |
| `src/validation/dataset.ts` | structural parse, duplicates, endpoint resolution |
| `src/graph/adjacency.ts` | provider -> edges, deterministic edge sort |
| `src/graph/build-graph.ts` | dataset -> graph |
| `src/graph/reachability.ts` | state-expanded BFS with a traversal predicate |
| `src/engine/classify-edge-risk.ts` | R4 precedence |
| `src/engine/normalize-change.ts` | validated change -> normalized change |
| `src/engine/path-selection.ts` | parent-chain reconstruction, cycle guard |
| `src/engine/result-builder.ts` | impact ordering, summary, semantics |
| `src/engine/analyze-change.ts` | orchestration and public engine factory |
| `src/workbook/read-workbook.ts` | strict XLSX -> `Dataset` adapter and participant row-count check |
| `src/practice/practice-report.ts` | deterministic practice totals, unreachable changes, cycles, leaves |
| `src/intelligence/telemetry/pair-index.ts` | nested directed pair indexes for declared and observed records |
| `src/intelligence/telemetry/aggregate-observations.ts` | per-pair status, calls, latency, and timestamp aggregates |
| `src/intelligence/telemetry/reconcile.ts` | exact-pair classification and evidence explorer |
| `src/intelligence/telemetry/statistics.ts` | deterministic scope/summary, median, nearest-rank percentile |
| `src/intelligence/telemetry/report-builder.ts` | invariant checks, JSON report, Markdown evidence report |
| `src/intelligence/telemetry/index.ts` | public telemetry intelligence surface |

## Validation boundary

Every external record passes through Zod. The schemas:

- reject wrong types and unknown enum values with `INVALID_RECORD` /
  `INVALID_ENUM`;
- normalize blank optional strings to `null` rather than guessing;
- require a real calendar day for IST timestamps, not just a regex match;
- reject duplicate component, dependency, change, rule, and telemetry observation IDs;
- resolve every dependency, telemetry, and change endpoint to a real component;
- require each of R1-R6 exactly once;
- never drop, repair, or silently default a missing required record.

`telemetry` is the only optional collection and defaults to `[]`. Telemetry
endpoints are validated because an unresolvable observation is a data-integrity
defect, even though telemetry never affects traversal.

Errors carry `code`, `entity`, `field`, `recordId`, and `index` where known.
There is no partial result path.

## Graph and traversal state

The dependency graph is an adjacency list keyed by `provider_id`. Each list is
sorted by `edge_id` once, which makes all later ordering deterministic.

Naive cycle handling would either loop forever or filter out the root, and
filtering the root would wrongly suppress R3 propagation after the root is
re-entered by a cycle. Instead the traversal expands each component into two
states:

- `INITIAL`: only the root, before any edge. R2 applies to outgoing edges.
- `DOWNSTREAM`: every reached component, including the root on a return edge.
  R3 applies; all contract types are traversable.

The state key is `phase + ":" + componentId`. Per risk pass, each of the at
most `2 * V` states is enqueued at most once. A self-loop from the root moves
it to `DOWNSTREAM` and terminates; a root re-entry cannot restart R2.

## Strongest-path algorithm

Risk is an ordered three-value scale. For a threshold `T`, a breadth-first
search traverses only edges whose classification rank is at least `T`. Running
`T = High`, then `Degraded`, then `Uncertain` yields maximum-bottleneck
reachability:

- A component first reached in the High pass has a High path and no stronger
  path exists.
- A component first reached in the Degraded pass has a Degraded bottleneck and
  no High path exists.
- Everything reached only in the Uncertain pass is Uncertain.

BFS is sufficient because hop count is the first tie-break. Within one pass,
the first discovery of a state is a shortest path. Because outgoing lists are
edge-ID sorted, discovery order also gives the lexicographically smallest
edge sequence among equal-length paths.

For each component the engine stores the first `(state, hop, path)` that
reached it and excludes the root from impacts. Reconstruction walks parent
pointers, reverses them, and derives `hopCount` from the edge list rather than
storing a redundant counter.

## Telemetry reconciliation boundary

The reconciliation subsystem indexes exact directed `(consumer_id, provider_id)`
pairs in nested maps. It compares declared and observed pairs without changing
the dependency array, the graph, or the official result path. A telemetry-only
pair is reported as `OBSERVED_NOT_DECLARED` and remains outside the official
graph. A declared pair without a matching observation is reported as
`DECLARED_NOT_OBSERVED_IN_SAMPLE`, never as a dead dependency.

## Complexity

Let `V` be components and `E` dependencies.

- Validation: `O(V + E)` expected, plus Zod parse cost.
- Adjacency sort: `O(E log E)` once.
- Traversal: three passes over at most `2V` states and `E` edges, `O(V + E)`.
- Path reconstruction: `O(V)` per affected component, `O(V^2)` worst case for
  the full output, in addition to output size.
- Memory: `O(V + E)` for graph, nodes, queue, and result.

For telemetry reconciliation, with `D` dependency records, `T` observations, and
`P` unique directed pairs: pair indexing and aggregation are `O(D + T)` apart
from latency sorting, reconciliation is `O(D + T)`, report ordering is
`O(P log P)`, and memory is `O(D + T + P)`.

The risk scale is fixed at three levels. A generic widest-path priority queue
would add code and tie-break complexity for no asymptotic gain here; the
three-pass BFS is smaller and makes the R5 ordering auditable.

## Determinism

There is no randomness, clock, environment, locale, network, or mutable global
state. Deterministic inputs come from:

- edges sorted by `edge_id`;
- BFS queue order;
- explicit path tie-break (risk, hops, edge-ID sequence);
- final impacts sorted by `componentId`;
- fixed semantics literals and summary counts;
- telemetry pairs sorted by consumer, provider, and status;
- declared edges and observation IDs sorted before aggregation.

The test suite analyzes permuted component/dependency/change/rule arrays and
asserts byte-identical JSON.

## Known trade-offs

- Analysis recomputes edge classification on every pass. At the expected PS-04
  scale this is cheaper than adding a cache and its invalidation surface.
- The graph is rebuilt per engine instance, not cached across datasets. That
  keeps dataset identity and validation guarantees simple.
- The workbook adapter pins the published five data-sheet headers and the
  60/107/600/36/6 participant row counts. Relax the count check when a second
  participant pack or updated workbook is supported.
- Unknown extra fields on records are ignored by Zod rather than rejected.
  Upgrade to `.strict()` when a second producer is added and field drift
  becomes a real risk.
