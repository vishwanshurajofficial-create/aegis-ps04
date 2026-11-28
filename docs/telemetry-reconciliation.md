# Telemetry reconciliation

AEGIS INTELLIGENCE 0.3A performs evidence-based reconciliation of the supplied
synthetic dependency and telemetry records. It compares the declared directed
dependency pairs with the directed interactions represented in the telemetry
sample. It does not discover a real production architecture and does not add
edges to the official R1-R6 graph.

## Public API

```ts
import {
  createTelemetryExplorer,
  reconcileTelemetry,
  renderTelemetryMarkdown,
} from "aegis-ps04";

const report = reconcileTelemetry(dataset);
const evidence = createTelemetryExplorer(dataset)
  .getRelationshipEvidence("S002", "S001");
const markdown = renderTelemetryMarkdown(report, dataset);
```

`dataset` must be the output of `validateDataset` or the workbook adapter. The
function is pure: it reads the dataset, builds local indexes, and returns a new
report. It does not mutate the dataset, telemetry array, or official graph.

## Directed pair identity

A declared relationship is `consumer_id -> provider_id`. An observed
interaction uses the same ordered pair. Matching is exact; a reversed pair is
a different relationship. Two opposite-direction relationships can both exist
and are reported separately.

Pair indexes use nested `Map<consumerId, Map<providerId, ...>>` structures.
They do not concatenate IDs into delimiter-based keys, so an ID containing a
separator cannot collide with another pair.

## Classifications

| Classification | Meaning |
| --- | --- |
| `DECLARED_AND_OBSERVED` | The exact declared pair has at least one matching telemetry observation. |
| `DECLARED_NOT_OBSERVED_IN_SAMPLE` | The exact declared pair has no matching observation in this telemetry sample. |
| `OBSERVED_NOT_DECLARED` | The exact observed pair has no matching declared dependency. |

`DECLARED_NOT_OBSERVED_IN_SAMPLE` is not a claim that a dependency is unused,
inactive, obsolete, or nonexistent. The sample may miss infrequent execution,
conditional behavior, or instrumentation coverage.

`OBSERVED_NOT_DECLARED` is an investigation candidate. It is not automatically
a contractual dependency, a hard dependency, a security vulnerability, or a
production defect, and it is never inserted into the official graph.

## Parallel declared relationships

The same consumer/provider pair may have multiple declared records. The
reconciliation result is grouped by pair, but `declaredEdges` contains every
edge record, sorted by `edge_id`, with its own `contract_type`, `strength`, and
`evidence`. No edge is selected, merged, or discarded.

Telemetry has no contract type. No API, Data, Event, or Auth classification is
inferred for an observed interaction, including when an observed pair matches
a declared pair.

## Telemetry aggregation

For each observed pair, the report includes:

- unique observation count and sorted observation IDs;
- total reported calls (`sum(calls)`);
- observation counts by status: `OK`, `Retry`, and `Timeout`;
- reported calls grouped by each observation status;
- minimum, maximum, arithmetic mean, median, and nearest-rank p95 latency;
- first and last observation timestamps.

Status counts are counts of observations, not proven individual request
outcomes. `reportedCallsByStatus` groups each observation's `calls` value by
that observation's reported status; it does not reclassify individual calls.

Latency statistics describe observations, not individual requests. For an
empty sample, every latency field is `null` rather than zero.

### Median and percentile method

Latency values are sorted numerically. The median is the middle value for an
odd count and the arithmetic mean of the two middle values for an even count.
The 95th percentile uses the nearest-rank method:

```text
index = ceil(0.95 * n) - 1
p95 = sortedLatencies[clamp(index, 0, n - 1)]
```

For example, 20 sorted values from 1 through 20 produce p95 = 19.

## Time semantics

Timestamps remain local IST strings in the validated
`YYYY-MM-DD HH:mm:ss` format. They are never converted to UTC. First and last
boundaries use lexical ordering only because validation enforces the identical
fixed-width format and a real calendar day.

## Evidence provenance

Every relationship carries the exact consumer/provider pair. Declared pairs
carry the full declared edge records. Observed pairs carry sorted observation
IDs, the status/latency aggregates, and timestamp boundaries. Raw telemetry
arrays are available through the explorer but are not copied wholesale into
the deterministic report.

```ts
const evidence = createTelemetryExplorer(dataset)
  .getRelationshipEvidence(consumerId, providerId);
```

An absent pair returns `{ found: false, status: null, declaredEdges: [],
observations: [] }`; it does not fabricate a relationship. Evidence lookups
are exact and direction-sensitive.

## Official engine isolation

The reconciliation subsystem is separate from `src/engine/analyze-change.ts`.
It never adds an observed pair to `dataset.dependencies`, never changes the
R1-R6 traversal, and never alters `analyzeChange` output or
`reports/practice-results.json`. The isolation tests build official results
before and after adding telemetry and assert deep equality.

## Actual participant run

Latest local run of the supplied workbook:

| Metric | Value |
| --- | ---: |
| Declared dependency records | 107 |
| Declared unique directed pairs | 107 |
| Telemetry observations | 600 |
| Observed unique directed pairs | 105 |
| `DECLARED_AND_OBSERVED` | 105 |
| `DECLARED_NOT_OBSERVED_IN_SAMPLE` | 2 |
| `OBSERVED_NOT_DECLARED` | 0 |

The two declared-not-observed pairs are `S007 -> S005` (`L010`) and
`S053 -> S056` (`L099`). No observed-only pairs appeared in this sample. This
is a property of the supplied sample, not proof that the declared graph is
complete.

The sample contains 199 OK, 195 Retry, and 206 Timeout observations. Its
latency range is 1-800 ms, with arithmetic mean 412.098 ms, median 406.5 ms,
and nearest-rank p95 763 ms. These figures describe observations.

## Performance

Observed local runs ranged from about 42 to 49 ms to load and validate the
workbook, 1.7 to 2.1 ms to reconcile 107 declared pairs and 600 observations,
and 44 to 51 ms total. Heap after reconciliation was about 18.6 to 18.8 MB;
RSS was about 91 MB. The latest exact values are recorded separately in
`reports/telemetry-reconciliation-runtime.json`; runtime is a measurement, not
deterministic report content.

The implementation is in-memory and single-threaded. Pair indexing is O(D + T);
aggregation is O(T) apart from sorting latency samples; reconciliation is
O(D + T); report sorting is O(P log P), where D is declared dependency records,
T is telemetry observations, and P is unique directed pairs.

## Known limitations

- The dataset and telemetry are synthetic and bounded; this is not real-world
  architecture discovery.
- A missing observation does not prove absence of a dependency.
- An observed interaction does not prove a contractual dependency, its
  strength, its contract type, or outage propagation.
- Telemetry-only pairs are candidates and are not official graph edges.
- Status counts and latency statistics describe observations, not individual
  requests.
- The adapter pins the participant workbook format and row counts.
- The report does not compare against jury-only validation data.
