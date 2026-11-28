# Verification

All data below was produced locally in this repository. Unit and differential
tests use synthetic fixtures. The participant workbook was read only by the
practice, telemetry-reconciliation, uncertainty-frontier, counterfactual, and
change-proof commands described below; `JURY_ONLY_Validation.xlsx` was not read
or used. The stress benchmark is synthetic and does not read the workbook.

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
| `npm test` | exit 0, 19 files, 179 tests passed |
| `npm run test:coverage` | exit 0, 179 passed |
| `npm run reconcile:telemetry -- <workbook>` | exit 0, 600 observations accounted for |
| `npm run uncertainty:frontier -- <workbook> --change CH009` | exit 0, 33 uncertain, 6 relevant, 4 outcome-changing |
| `npm run counterfactual -- <workbook> --change CH009 --scenario scenarios/L097-hard-confirmed.json` | exit 0, 3 risk changes, 0 set changes |
| `npm run change-proof -- --change CH009` | exit 0, 20 baseline affected, deterministic JSON/Markdown |
| `npm run change-proof -- --change CH009 --scenario scenarios/COMPOUND-001.json` | exit 0, 4 risk changes, 0 set changes |
| `npm run benchmark:graph` | exit 0, all four profiles deterministic, delta equality true |
| `npm audit --audit-level=high` | exit 0, 0 vulnerabilities |

Coverage from V8:

| Scope | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| All files | 96.85% | 85.15% | 98.97% | 98.34% |
| src/domain | 100% | 100% | 100% | 100% |
| src/engine | 97.05% | 91.66% | 100% | 96.55% |
| src/graph | 95.45% | 85% | 100% | 100% |
| src/intelligence/proof | 98.50% | 90.90% | 98.82% | 99.15% |
| src/intelligence/stress | 99.13% | 92.20% | 100% | 100% |
| src/practice | 95.34% | 80.43% | 95.83% | 100% |
| src/intelligence/telemetry | 93.24% | 78.50% | 100% | 93.43% |
| src/intelligence/uncertainty | 98.78% | 91.60% | 98.38% | 100% |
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
| `compound-scenarios.test.ts` | 5 | canonical operation order, atomic rejection, contract-null vs exclusion, additive and synergistic assumptions, alternative comparison |
| `change-proof.test.ts` | 9 | baseline/hypothetical proofs, original-record evidence, recommendations, disclaimers, added/removed/risk/path rendering, fingerprint permutation stability |
| `stress.test.ts` | 5 | seed determinism, shape coverage, cycle termination, compound overlay equality, allocation safeguards |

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
- Compound operations are applied in forward and reversed input order and must
  produce deep-equal counterfactual results; the source dataset is byte-equal
  after validation, overlay, and analysis.
- A first-hop `contractType: null` removes the R2 match and collapses the affected
  set, while the same null on a downstream edge changes nothing under R3. An
  `EXCLUDE_DEPENDENCY` on that downstream edge removes four consumers. These are
  three deliberately different outcomes, not aliases.
- A two-edge series where both edges are `Unknown`/`Inferred` is `Uncertain` at
  both consumers; promoting either edge alone leaves the downstream consumer
  `Uncertain`, and promoting both makes it `High`. This is the synthetic compound
  synergy check.
- Proof evidence keeps original dependency records when an assumption promotes an
  edge; scenario values appear only in assumptions. Telemetry gaps and
  observed-only pairs remain evidence, never edges.
- Proof recommendations are asserted by semantic ID, priority, and supporting
  evidence, including contract reclassification and dependency exclusion.
- Dataset, rule, telemetry, and operation array permutations produce identical
  dataset and analysis fingerprints. Baseline and hypothetical proof reports are
  checked for all 12 sections and the absence of generated timestamps.
- Synthetic profiles are checked for exact component/dependency counts, seed
  determinism, fan-out, chain, cycles, self-loops, and a disconnected region.
  Cyclic graphs terminate and repeated official analyses are deep-equal.
- The benchmark fails non-zero if repeated analysis is not equal or if the
  reported delta differs from `compareImpactResults`.

## Change Proof results

The actual `CH009` baseline has 20 affected consumers (0 High, 15 Degraded, 5
Uncertain), maximum 5 hops, and 6 relevant uncertain edges. The baseline
fingerprints are:

| Artifact | SHA-256 |
| --- | --- |
| Dataset | `6198a3c994dc96bb8f35d007567230a1724fd6bf51c178b9dfe68f18192a5040` |
| Rules | `46325a788aa5db886b61d1d121d6f2332580be846320e51cae33c7042522f8ed` |
| Analysis | `b6122e5030808c0ab2f33c65380784adf532596afd6a55f1cafae73a9e2792c5` |

Scenario proofs (all start from that baseline):

| Scenario | Affected | Delta | Analysis fingerprint |
| --- | ---: | --- | --- |
| `L030-HARD-CONFIRMED` | 20 | S018 Uncertain -> Degraded | `59c884da4478183cc87b8f3911b861210c7abc0c3523bc4970224f4569a83198` |
| `L097-HARD-CONFIRMED` | 20 | S052, S058, S059 Uncertain -> Degraded | `d8bd335b1a2d3aae9680ab09bee3c9bf7d2e16d5e092a55797e3d909a9625c33` |
| `COMPOUND-001` | 20 | 4 risk changes, 0 set changes | `718baa6a88bec3587096fc93e47105f7ff7b43389266faaa6faa76e0c665cf8f` |
| `COMPOUND-002` | 20 | 4 risk changes, 0 set changes | `905e936c486302c4e4d349229aa14c978e61e7c6dd57d6e8f9e6d3e47b9633b2` |
| `L101-CONTRACT-REMOVED` | 20 | none | `3a17c2ae387ca326241c78a6977b2c2e35867a61d0963dbd13d5a1d7fac2cea3` |
| `L008-CONTRACT-REMOVED` | 0 | 20 removed | `543178e92da847fc60d96c8aa1cee8459e3fe3d75aa1143e5ff65f1aa8c21341` |
| `L097-EXCLUDED` | 16 | 4 removed | `5ec278e7455bff4f332c287f6bf224d07810c324c72e895e28cb39ee9c44918a` |
| `L017-HARD-CONFIRMED-NO-CHANGE` | 20 | none | `4a4372c33aa0cdabfe62eb7a9a1a00b84d6cc94e37429d4a4f25897c469678bd` |

COMPOUND-001 assumes L030 Hard/Confirmed, L097 Hard/Confirmed, and L101
contract null. The first two are independently material (1 and 3 risk changes);
together they change 4. L101 contract null changes nothing because it is
downstream and its strength/evidence remain unresolved. L097 exclusion removes
S052, S057, S058, and S059; L008 first-hop contract removal removes all 20.

Reproducibility was checked by copying every deterministic proof JSON/Markdown,
rerunning the baseline and COMPOUND-001 commands, and comparing bytes: all were
identical. `-runtime.json` files were excluded because they are measurements.
These are simulated results.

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
- `proof/change-proof.ts` lines 50 and 87 are the empty-telemetry fallback and a
  defensive missing-edge guard; public proof inputs cannot reach the guard
  because the official engine only returns validated edges.
- `proof/report-builder.ts` gaps are optional empty sections and the internal
  missing-telemetry cell fallback, not the main 12-section path.
- `stress/generator.ts` gaps are array-index fallbacks, a forced Event contract
  branch, and the disconnected-range guard for tiny profiles.

These are implementation guards and error paths, not untested business rules.

## Untested assumptions and known gaps

- The participant workbook passed structural ingestion (60/107/600/36/6) and
  all 36 changes ran. This does not compare results with jury answers or hidden
  validation data.
- The cycle fixtures reuse the mandated IDs but their attributes are synthetic;
  they prove termination, not workbook content.
- Runtime in the proof artifacts is deterministic work only; the separate
  `-runtime.json` is a local observation and is not reproducible. The stress
  benchmark measured 0.64 ms baseline at 60/107 up to 43.56 ms at 10k/40k, with
  308 MiB RSS after the large run. It is a single-process local observation, not
  a load test or latency guarantee.
- Telemetry reconciliation is sample-bounded: absence from the supplied
  telemetry does not prove that a declared dependency is unused or dead, and an
  observed-only pair is not a confirmed dependency.
- Frontier and counterfactual results are hypothetical simulations over synthetic
  records. They do not prove that resolving an uncertain dependency is possible,
  safe, or sufficient to prevent an outage.
- The frontier promotes only one edge at a time. Compound scenarios can apply
  several assumptions atomically, but neither layer models correlated
  assumptions, timing, traffic volume, or simultaneous real changes.
- The actual workbook contains 105 observed pairs but no observed-only pairs;
  the observed-only branch is covered by synthetic tests, not the participant
  dataset.
- The adapter pins the published sheet names, headers, and row counts; a
  different participant pack requires a deliberate adapter change.
- Change Proof fingerprints prove reproducibility of the supplied inputs and
  analysis; they are not an external cryptographic attestation and do not prove
  the inputs are complete or correct.
- The stress generator covers one deterministic family of graph shapes. The
  20,000-component/100,000-dependency safeguard was not measured; only 10k/40k
  was benchmarked.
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
