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

Isolated uncertainty path (the official engine remains the oracle):
  -> createUncertaintyFrontier(dataset).analyzeChange(changeId)
     -> official analyzeChange baseline
     -> R4 uncertain edges + R2/R3 structural relevance + telemetry context
     -> one cloned Hard/Confirmed promotion per relevant edge
     -> compareImpactResults + deterministic outcome ranking
  -> createCounterfactualEngine(dataset).evaluate(changeId, scenario)
     -> validate scenario -> clone overlay -> official analyzeChange -> diff
     -> HYPOTHETICAL result, never a dataset mutation

Evidence proof path (official results remain the oracle):
  -> createChangeProof(dataset, changeId, { scenario? })
     -> optional validateScenario + one compound counterfactual
     -> uncertainty frontier + telemetry reconciliation + original dependency records
     -> deterministic recommendations, limitations, disclaimers
     -> canonical SHA-256 dataset/rules/scenario/analysis fingerprints
  -> renderChangeProofMarkdown(proof)

Synthetic stress path (no official report overwrite):
  -> generateSyntheticGraph({ id, components, dependencies, seed })
     -> seeded fan-out, chain, tree, random, cycle, self-loop, disconnected region
     -> validateDataset at the normal boundary
  -> benchmark: official baseline, compound counterfactual, delta, all changes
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
createUncertaintyFrontier(dataset: Dataset): UncertaintyFrontier
frontier.analyzeChange(changeId: string): UncertaintyFrontierResult
createCounterfactualEngine(dataset: Dataset): CounterfactualEngine
engine.evaluate(changeId: string, scenario: CounterfactualScenario): CounterfactualResult
applyScenarioOverlay(dataset: Dataset, scenario: CounterfactualScenario): Dataset
compareImpactResults(baseline, scenario): ImpactDelta
renderUncertaintyFrontierMarkdown(result): string
renderCounterfactualMarkdown(result): string
createChangeProof(dataset, changeId, options?): ChangeProof
renderChangeProofMarkdown(proof): string
fingerprintDataset(dataset): string
fingerprintRules(dataset): string
fingerprintScenario(scenario): string
generateSyntheticGraph(profile): SyntheticGraph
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
| `src/intelligence/uncertainty/types.ts` | frontier, scenario, path-diff, and counterfactual result vocabulary |
| `src/intelligence/uncertainty/schemas.ts` | strict Zod scenario/operation schema and typed validation error |
| `src/intelligence/uncertainty/scenario-validation.ts` | known-edge, duplicate/contradictory, empty, and ordering checks |
| `src/intelligence/uncertainty/scenario-overlay.ts` | immutable cloned dataset with overrides/exclusions |
| `src/intelligence/uncertainty/impact-diff.ts` | non-root added/removed/risk/path delta |
| `src/intelligence/uncertainty/counterfactual-engine.ts` | validate, overlay, official re-analysis, `HYPOTHETICAL` result |
| `src/intelligence/uncertainty/frontier-analysis.ts` | uncertain-edge collection, R2/R3 relevance, isolated promotions, ranking |
| `src/intelligence/uncertainty/frontier.ts` | `createUncertaintyFrontier` factory |
| `src/intelligence/uncertainty/sensitivity-analysis.ts` | public frontier analysis entry point |
| `src/intelligence/uncertainty/report-builder.ts` | deterministic frontier and counterfactual Markdown |
| `src/intelligence/proof/types.ts` | proof evidence, recommendation, provenance, and disclaimer vocabulary |
| `src/intelligence/proof/fingerprint.ts` | canonical JSON and SHA-256 dataset/rules/scenario/analysis fingerprints |
| `src/intelligence/proof/change-proof.ts` | official baseline/counterfactual plus evidence, recommendations, limitations, disclaimers |
| `src/intelligence/proof/report-builder.ts` | deterministic 12-section proof Markdown |
| `src/intelligence/stress/generator.ts` | seeded synthetic graph profiles, shape metrics, allocation safeguards |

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

## Uncertainty and counterfactual boundary

The uncertainty subsystem is an experiment layer over the unchanged official
engine. R4 uncertainty, telemetry observation coverage, and hypothetical
assumptions are three separate fields; none is collapsed into a confidence
score. Telemetry is read through `createTelemetryExplorer` and aggregated for
context only.

Structural relevance uses `reachableStates` with the same phase predicate as the
official traversal: R2 applies in `INITIAL`, R3 applies in `DOWNSTREAM`. It does
not filter by edge risk, because a weak edge can be structurally relevant even
when a stronger alternative dominates it. This is why
`NO_CHANGE_TO_BEST_RESULT` is a valid outcome and is never labeled unreachable.

For each relevant uncertain edge the frontier evaluates exactly one scenario
that overrides that edge to `Hard` and `Confirmed`. The baseline is computed
once, but each promotion gets a fresh cloned overlay and engine. Scenarios are
therefore independent and cannot leak into one another.

`applyScenarioOverlay` clones the whole dataset and applies only named fields of
named edges. Omitted override fields preserve the original; explicit `null`
removes the value for that scenario. `EXCLUDE_DEPENDENCY` removes the edge from
the clone only. Endpoints are never editable. `compareImpactResults` filters the
root, compares by component ID, and sorts every delta section.

Every counterfactual result carries `classification: "HYPOTHETICAL"` and
false disclaimers for facts, telemetry-established dependency, and outage
prediction. Official benchmark reports are never overwritten.

## Change Proof boundary

A proof is read-only over the same validated `Dataset`. It does not parse or
repair records. The baseline comes from the official engine (or the 0.3B
frontier, which itself calls the official engine). A hypothetical proof calls
`createCounterfactualEngine` once, then reuses that result rather than replaying
the scenario. The uncertainty frontier is computed once for evidence, and
telemetry reconciliation once for coverage context.

Evidence is deliberately redundant. Every affected path stores the original
`Dependency` records, not scenario values, so a promoted edge still shows its
source strength/evidence. Telemetry observations are attached to the exact
directed `(consumer, provider)` pair; an observed-only pair is reported as a
candidate and never becomes a path. Recommendations are pure functions of the
analyzed result, frontier, telemetry gaps, and assumptions, with semantic IDs
sorted alphabetically.

Fingerprints are canonical JSON hashes, not database IDs. Dataset arrays are
sorted by stable IDs, scenario operations by edge ID/type, and object keys
recursively. The analysis fingerprint includes the dataset/rules/scenario
fingerprints, change, baseline, counterfactual, delta, and assumptions. Report
Markdown contains no clock or random value.

## Stress boundary

The stress generator emits records in the same shape as workbook ingestion and
runs `validateDataset` before analysis. It does not bypass R1-R6 or inject
precomputed answers. Seeded random edges create cycles and self-loops, so the
same state-expanded traversal and cycle guards are exercised. The benchmark is
the only place that measures local runtime and heap/RSS; those numbers are not
part of deterministic proof artifacts.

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

For the uncertainty frontier, the baseline is one official analysis and the
reachability check is one state-expanded traversal. If `U` uncertain edges are
relevant, the frontier runs `U` isolated analyses; total time is
`O((U + 1) * (V + E))` plus sorting, and memory is `O(V + E)` per analysis. This
is deliberately simple and bounded by the participant dataset; batching all
promotions would break isolation and make the result harder to audit.

A Change Proof costs one official baseline, optionally one compound
counterfactual, one frontier, and one reconciliation. The frontier itself may
run `U` isolated analyses for relevant uncertain edges, so the dominant term is
`O((U + 1) * (V + E))`; evidence copying and fingerprint serialization are
`O(V + E)` plus output size. The proof does not cache across calls, matching the
stateless engine model.

The stress generator allocates `O(V + E)` records and `O(V + E)` union-find,
adjacency, and shape counters. The benchmark runs the official engine and one
compound scenario, so its analysis cost is the normal `O(V + E)` traversal plus
`O(E log E)` adjacency sorting and clone allocation.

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
- declared edges and observation IDs sorted before aggregation;
- uncertain edges sorted by `edge_id` before promotion;
- scenario operations applied in `edge_id` order;
- frontier entries ranked by outcome, difference count, then `edge_id`;
- delta sections sorted by component ID;
- proof dataset/rules/change/telemetry arrays sorted by stable ID for fingerprints;
- proof recommendations sorted by semantic ID;
- synthetic graphs seeded with an explicit integer, never `Math.random()`;
- report JSON/Markdown contains no timestamp or random identifier.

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
- The frontier recomputes an engine per relevant promotion instead of caching
  intermediate results. At 107 dependencies and 33 uncertain edges this is
  negligible; upgrade if the dataset or frontier grows by orders of magnitude.
- Single-edge promotion can never add an affected component under official
  traversal, because the uncertain edge is already traversable in the baseline.
  `CHANGES_AFFECTED_SET` remains a supported delta outcome for explicit
  contract scenarios, not a fabricated frontier claim.
- A proof recomputes the frontier on every call instead of caching it. At
  participant scale this is small and keeps the proof self-contained; upgrade if
  proofs are generated for very large datasets in batches.
- Stress memory is reported as process heap/RSS snapshots. V8 can collect during
  the run, so a negative heap delta is possible; RSS is the coarser but more
  stable footprint signal.
