# Verification

All data below was produced locally in this repository. No workbook record or
JURY-only validation file was used.

## Environment

| Tool | Version |
| --- | --- |
| Node.js | 24.21.0 |
| npm | 11.19.0 |
| TypeScript | 7.0.2 |
| Vitest | 5.1.2 |
| @vitest/coverage-v8 | 5.1.2 |
| zod | 4.6.7 |
| @types/node | 26.6.11 |

## Gate results

| Command | Result |
| --- | --- |
| `npm run typecheck` | exit 0, no diagnostics |
| `npm run build` | exit 0, `dist/` produced |
| `npm test` | exit 0, 12 files, 102 tests passed |
| `npm run test:coverage` | exit 0, 102 passed |

Coverage from V8:

| Scope | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- |
| All files | 97.35% | 87.17% | 100% | 99% |
| src/domain | 100% | 100% | 100% | 100% |
| src/engine | 97.05% | 91.66% | 100% | 96.55% |
| src/graph | 95.45% | 85% | 100% | 100% |
| src/validation | 97.8% | 84.21% | 100% | 100% |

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
| `validation.test.ts` | 22 | schema, enum, duplicate, endpoint, rule, telemetry errors |
| `deterministic-output.test.ts` | 4 | repeated runs and permuted input order |
| `rule-isolation.test.ts` | 6 | criticality, owner, urgency, telemetry isolation |
| `analyze-change.test.ts` | 9 | exact result shape, sorting, root, unknown IDs, forged data |
| `differential.test.ts` | 1 | 80 randomized graphs vs exhaustive path enumeration |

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

These are defensive checks, not untested business rules.

## Untested assumptions and known gaps

- No workbook adapter exists, so column-to-field mapping and source-data
  conformance are unverified by design. Tests use synthetic fixtures only.
- The cycle fixtures reuse the mandated IDs but their attributes are synthetic;
  they prove termination, not workbook content.
- Performance is reasoned about (`O(E log E + V + E)`) but not benchmarked on
  the real dataset size. No memory profile was run.
- Timestamps accept exactly `YYYY-MM-DD HH:mm:ss` in IST with a real calendar
  day; timezone offsets and other formats are rejected.
- Numeric ID formats are not constrained beyond non-empty strings; ordering
  assumes the documented zero-padded style for human-readable lexicographic
  output, though correctness does not depend on the padding.
- The engine is pure and single-threaded; concurrent use of one engine is safe
  because it holds only immutable maps, but this was not stress-tested.
- Passing tests do not prove agreement with the real PS-04 workbook or the
  hidden validation set. They prove conformance to the stated R1-R6 contract.
