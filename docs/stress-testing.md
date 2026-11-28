# Synthetic Graph Stress Testing

The stress generator builds deterministic synthetic datasets, validates them
through the same `validateDataset` boundary as workbook records, and runs the
official engine plus the compound counterfactual. It does not modify the
workbook, the official reports, or R1-R6.

```ts
import { generateSyntheticGraph, validateDataset } from "aegis-ps04";

const graph = generateSyntheticGraph({
  id: "small",
  components: 1_000,
  dependencies: 4_000,
  seed: 10004000,
});
const dataset = validateDataset(graph.dataset);
```

`generateSyntheticGraph` returns `{ profileId, dataset, shape }`. The shape
records weak-component count, self-loops, cycle edges, fan-out edges, chain
edges, disconnected edges, and maximum in/out degree. IDs are deterministic:
`S000001`, `L000001`, `CH001`, `CH002`.

## Profiles

| ID | Components | Dependencies | Purpose |
| --- | ---: | ---: | --- |
| `participant` | 60 | 107 | Workbook-scale control with cycles and fan-out. |
| `small` | 1,000 | 4,000 | Fast regression and memory baseline. |
| `medium` | 5,000 | 20,000 | Mid-size traversal. |
| `large` | 10,000 | 40,000 | Upper stress target. |

Each graph contains a root fan-out (Event-compatible first hop), a long chain,
a balanced tree core, deterministic random edges, cycle-producing edges,
occasional self-loops, null contracts, and a disconnected tail region. The
fan-out plus chain guarantees alternate candidate paths to early components
(for example a direct root edge and a two-hop path), so the strongest-path rule
is exercised alongside cycles. The
generator uses a seeded `mulberry32` PRNG; no clock or environment input is
read. The participant profile has 60/107 exactly, but it is synthetic and is
not a replica of the workbook.

Safeguards: at least 2 components, at least 1 dependency, at most 20,000
components, at most 100,000 dependencies, and integer seeds. Exceeding a bound
throws before allocation.

## Benchmark

```bash
npm run build
npm run benchmark:graph
npm run benchmark:graph -- --profile participant,small
```

The runner generates and validates the dataset, builds one engine, runs the
baseline twice, applies a two-operation compound overlay, runs one
counterfactual, recomputes the delta, and runs all changes. It checks:

- generated components/dependencies match the requested counts;
- repeated baseline analyses are deep-equal;
- the reported delta equals `compareImpactResults`;
- the counterfactual baseline equals the official baseline.

Any determinism or delta mismatch exits non-zero. Startup, generation, and
validation are included in the runtime artifact; they are not included in the
iterations per second figures.

Results from one local run (Node 24.21.0, Apple machine) are written to
`reports/stress/graph-benchmark-runtime.json`:

| Profile | V / E | Generate | Validate | Baseline | Counterfactual | All changes | Heap after | RSS after |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| participant | 60 / 107 | 0.75 ms | 3.91 ms | 0.64 ms | 0.95 ms | 0.29 ms | 17.2 MiB | 78.5 MiB |
| small | 1,000 / 4,000 | 4.84 ms | 8.17 ms | 3.16 ms | 9.84 ms | 5.48 ms | 28.4 MiB | 110.7 MiB |
| medium | 5,000 / 20,000 | 18.22 ms | 19.70 ms | 19.37 ms | 51.53 ms | 16.67 ms | 58.9 MiB | 171.4 MiB |
| large | 10,000 / 40,000 | 26.52 ms | 37.16 ms | 43.56 ms | 107.87 ms | 98.56 ms | 81.5 MiB | 308.0 MiB |

`Heap after` and `RSS after` are `process.memoryUsage()` snapshots in MiB. The large
run reported a negative heap delta (-24.8 MiB) because V8 collected during the
measurement; that is a GC artifact, not memory savings. Use RSS for a rough
process footprint and rerun for a stable comparison.

## Observations

- The state-expanded BFS terminates with cycles and self-loops; every
  component is reported at most once.
- Strongest-path selection is not surprised by dense random edges. On the
  large graph, 7,999 of 10,000 components are affected by the Event root change,
  with 7,114, 712, and 173 at High, Degraded, and Uncertain respectively; the
  remaining components are disconnected from the root.
- Maximum observed hop count grows from 6 (participant) to 15 (large), while
  baseline time grows from 0.64 ms to 43.56 ms. The counterfactual is roughly
  1.5-3.1x the baseline because it builds a clone and re-runs the official engine.
- Telemetry is empty in synthetic graphs by design. These runs measure graph
  structure and official analysis, not telemetry reconciliation cost.
- The large profile is still far below the 20k/100k safeguard. Results at
  20k/100k were not measured on this machine.

## Interpretation limits

These are synthetic graphs, not production topology or a load test. Timings are
single-process, single-threaded local observations and are not service-level
objectives. The generator produces a particular family of shapes; it cannot
prove behavior for every possible graph. Cycle and disconnected-region counts
depend on the seed and profile. Use the benchmark to catch algorithmic
regressions and gross memory problems, not to promise production latency.
