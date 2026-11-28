# Verification

All data below was produced locally in this repository. Unit and differential
tests use synthetic fixtures. The participant workbook was read only by the
practice, telemetry-reconciliation, uncertainty-frontier, and counterfactual
commands described below; `JURY_ONLY_Validation.xlsx` was not read or used.

## Environment

| Tool | Version |
| --- | --- |
| Node.js | 24.21.0 |
| npm | 11.19.0 |
| TypeScript | 7.0.2 |
| Vitest | 5.1.2 |
| @vitest/coverage-v8 | 5.1.2 |
| zod | 4.6.7 |
| @e965/xlsx | 0.20.3 |
| @types/node | 26.6.11 |

## Gate results

| Command | Result |
| --- | --- |
| `npm run typecheck` | exit 0, no diagnostics |
| `npm run build` | exit 0, `dist/` produced |
| `npm test` | exit 0, 16 files, 160 tests passed |
| `npm run test:coverage` | exit 0, 160 passed |
| `npm run reconcile:telemetry -- <workbook>` | exit 0, 600 observations accounted for |
| `npm run uncertainty:frontier -- <workbook> --change CH009` | exit 0, 33 uncertain, 6 relevant, 4 outcome-changing |
| `npm run counterfactual -- <workbook> --change CH009 --scenario scenarios/L097-hard-confirmed.json` | exit 0, 3 risk changes, 0 set changes |

Coverage from V8:

| Scope | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| All files | 95.71% | 82.60% | 97.42% | 97.87% |
| src/domain | 100% | 100% | 100% | 100% |
| src/engine | 97.05% | 91.66% | 100% | 96.55% |
| src/graph | 95.45% | 85% | 100% | 100% |
| src/practice | 95.34% | 80.43% | 95.83% | 100% |
| src/intelligence/telemetry | 93.24% | 77.57% | 100% | 93.43% |
| src/intelligence/uncertainty | 97.56% | 91.60% | 93.54% | 100% |
| src/validation | 97.84% | 84.21% | 100% | 100% |
| src/workbook | 93.2% | 73.77% | 100% | 98.73% |

`src/index.ts` reports 0% because it contains only re-exports and therefore no
executable statements. That is a measurement artifact, not dead code.

## Test inventory

| File | Tests | Focus |
| --- | --- | --- |
| `edge-risk.test.ts` | 17 | complete R4 strength x evidence matrix and purity |
| `direction.test.ts` | 5 | R1 provider -> consumer, no reverse propagation |
| `first-hop.test.ts` | 9 | all six change types, schema alias, blank exclusion |
| `propagation.test.ts` | 4 | R3 contract freedom and root-return downstream state |
| `path-risk.test.ts` | 9 | weakest edge, strongest path, hop/edge tie-breaks |
| `cycles.test.ts` | 9 | self-loop, reciprocal, multi-node, root-return, exits |
| `missing-data.test.ts` | 7 | missing/unknown strength and evidence, blank contracts |
| `validation.test.ts` | 23 | schema, enum, duplicate, endpoint, rule, telemetry errors |
| `deterministic-output.test.ts` | 4 | repeated runs and permuted input order |
| `rule-isolation.test.ts` | 6 | criticality, owner, urgency, telemetry isolation |
| `analyze-change.test.ts` | 9 | exact result shape, sorting, root, unknown IDs, forged data |
| `differential.test.ts` | 1 | 80 randomized graphs vs exhaustive path enumeration |
| `workbook.test.ts` | 9 | sheet/header/cell/type/count/endpoint adapter failures |
| `practice-report.test.ts` | 4 | totals, cycles, leaves, empty report, determinism |
| `telemetry-reconciliation.test.ts` | 16 | direction, parallel edges, aggregation, percentiles, evidence, determinism, isolation, Markdown, report invariants |
| `uncertainty-counterfactual.test.ts` | 28 | R4 reasons, R2/R3 relevance, isolated promotions, outcomes, scenario schema/overrides/exclusions, immutable overlay, delta, telemetry isolation, deterministic reports |

## Adversarial checks

- Reverse-direction traps confirm R1 is not accidentally bidirectional.
- All incompatible contract types are tested against every wrong first-hop type.
- A blank first-hop contract is proven excluded for incompatible changes but
  allowed for `Unavailable` and downstream.
- Root-return cycles prove R3 survives a return to the root without restarting
  the R2 filter.
- Self-loops, two-node cycles, multi-node cycles, dense mixed-risk cycles, and
  cycles with valid exits all terminate with each component reported once.
- A shorter Degraded path is proven to lose to a longer all-High path.
- A weaker alternative is proven unable to downgrade a direct High path.
- Equal-risk ties are settled by hop count, then edge-ID sequence.
- Missing evidence/strength and `Unknown`/`Inferred` all resolve to `Uncertain`.
- Invalid enums, duplicate IDs, bad endpoints, missing rules, invalid
  timestamps, negative telemetry, and malformed records all fail loudly.
- Telemetry observations never create edges and never change risk.
- Reconciliation keeps exact directed pairs separate, including reversed pairs;
  parallel declared edges remain preserved; observed-only pairs are candidates
  with no official edge.
- Telemetry aggregates are checked for exact observation counts, calls, status
  distribution, latency min/max/mean/median/nearest-rank p95, and timestamp
  boundaries.
- Reconciliation does not mutate the Dataset, and official results before and
  after adding telemetry are deep-equal.
- The workbook adapter rejects wrong/missing sheets, headers, columns, merged
  cells, formulas, dates, booleans, unsupported cells, blank required cells,
  blank rows, and participant row-count mismatches.
- The participant workbook itself passes the adapter, and all 36 changes run.
- The same workbook yields 107 declared pairs, 105 observed pairs, 105
  declared-and-observed, 2 declared-not-observed-in-sample, and 0
  observed-not-declared; all 600 observations are accounted for.
- Reconciliation JSON is byte-identical across repeated runs.
- The frontier promotes one uncertain edge per scenario and never all at once;
  an edge outside the R2/R3 reachable region is `NOT_RELEVANT`, while a
  reachable edge dominated by a stronger path is `NO_CHANGE_TO_BEST_RESULT`, not
  unreachable.
- Scenario operations reject unknown edges, duplicates, contradictory
  operations, empty operation lists, blank IDs/reasons, invalid enums, and
  unknown fields; omitted overrides preserve originals and explicit `null`
  removes the value in the overlay.
- Counterfactual and frontier runs leave a frozen source dataset unchanged, and
  adding telemetry changes coverage context but never risk or scenario output.
- Added, removed, risk, and path deltas are each covered, with root exclusion,
  exact before/after counts, and canonical component/edge ordering.
- The actual `CH009` run finds 33 uncertain dependencies, 6 structurally relevant,
  4 outcome-changing, and 2 no-change. Promoting `L097` leaves 20 affected but
  changes `S052`, `S058`, and `S059` from `Uncertain` to `Degraded`. Promoting
  `L017` is a zero-difference scenario. These are simulated results.

## Differential check

`tests/differential.test.ts` generates 80 deterministic pseudo-random graphs
over four components, including self-loops, repeated pairs, all contract types,
and missing strength/evidence. For each graph it enumerates every state-simple
path in the expanded `(component, phase)` graph, computes the reference risk
with the same R4 classifier, and selects the reference path by strongest risk,
then fewest hops, then lexicographic edge sequence. It then asserts the exact
component set, risk, hop count, component path, and edge path against the
production BFS. The test also asserts that the sample is non-vacuous (more than
20 trials with impacts and at least one path of two or more hops).

## Why the remaining coverage gap exists

- `path-selection.ts` lines 30 and 40 are internal guards for a missing node
  and a parent-cycle; the BFS cannot construct either.
- `reachability.ts` lines 55-57 are `noUncheckedIndexedAccess` guards for a
  queue entry that is always present by construction.
- `dataset.ts` lines 54-57 cover a Zod failure with no issue; Zod always emits
  at least one issue on failure.
- `schemas.ts` lines 109/124-125/129 cover absent/empty issue paths and a
  non-string record ID; malformed inputs in practice always have a path and a
  string ID when the ID itself parsed.
- `adjacency.ts` line 10 is the equal-edge-ID branch, unreachable because
  duplicate edge IDs are rejected during validation.
- `read-workbook.ts` line 194 is the success return after the participant count
  loop; unit fixtures hit the mismatch path, while the real workbook exercises
  success outside the coverage run.
- The telemetry module gaps are invariant guards, empty/branch fallbacks, and
  Markdown empty-section paths; deterministic core paths are exercised by the
  synthetic tests and the real workbook run.
- `uncertainty/frontier-analysis.ts` line 65 is the `CHANGES_AFFECTED_SET`
  branch. A single Hard/Confirmed promotion cannot add a component: the original
  uncertain edge is already traversable in the baseline. Contract overrides can
  add components and are covered through the counterfactual delta path.
- `uncertainty/impact-diff.ts` line 11 is an equal-string comparator branch that
  unique component IDs cannot produce, and line 75 is a defensive pair guard
  unreachable after the added/removed checks.
- `uncertainty/schemas.ts` lines 71-72 are the no-issues branch; Zod always emits
  at least one issue on failure. The re-export barrels
  (`uncertainty/index.ts`, `sensitivity-analysis.ts`) contain no executable
  statements.
- `uncertainty/report-builder.ts` branch gaps are empty/optional Markdown
  sections and fallback values, not untested delta logic.

These are implementation guards and error paths, not untested business rules.

## Untested assumptions and known gaps

- The participant workbook passed structural ingestion (60/107/600/36/6) and
  all 36 changes ran. This does not compare results with jury answers or hidden
  validation data.
- The cycle fixtures reuse the mandated IDs but their attributes are synthetic;
  they prove termination, not workbook content.
- Runtime is a few local observations (about 42-49 ms load, 1.7-2.1 ms
  reconciliation, and 18.6-18.8 MB heap after reconciliation). It is not a load
  or stress benchmark.
- Telemetry reconciliation is sample-bounded: absence from the supplied
  telemetry does not prove that a declared dependency is unused or dead, and an
  observed-only pair is not a confirmed dependency.
- Frontier and counterfactual results are hypothetical simulations over synthetic
  records. They do not prove that resolving an uncertain dependency is possible,
  safe, or sufficient to prevent an outage.
- The frontier promotes only one edge at a time. It does not model correlated
  assumptions, timing, traffic volume, or simultaneous changes.
- The actual workbook contains 105 observed pairs but no observed-only pairs;
  the observed-only branch is covered by synthetic tests, not the participant
  dataset.
- The adapter pins the published sheet names, headers, and row counts; a
  different participant pack requires a deliberate adapter change.
- Timestamps accept exactly `YYYY-MM-DD HH:mm:ss` in IST with a real calendar
  day; timezone offsets and other formats are rejected.
- Numeric ID formats are not constrained beyond non-empty strings; ordering
  assumes the documented zero-padded style for human-readable lexicographic
  output, though correctness does not depend on the padding.
- The engine is pure and single-threaded; concurrent use of one engine is safe
  because it holds only immutable maps, but this was not stress-tested.
- No hidden validation set or jury answer was read. Passing tests and the
  participant run prove conformance to the stated R1-R6 contract, not agreement
  with withheld expected answers.
