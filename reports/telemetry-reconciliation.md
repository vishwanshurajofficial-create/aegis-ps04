# AEGIS Telemetry Reconciliation

Evidence-based reconciliation of the supplied synthetic dependency and telemetry records.

## Scope

| Metric | Value |
| --- | ---: |
| Declared dependency records | 107 |
| Declared unique directed pairs | 107 |
| Telemetry observations | 600 |
| Observed unique directed pairs | 105 |
| Reconciled directed pairs | 107 |

## Classification counts

| Classification | Pairs |
| --- | ---: |
| DECLARED_AND_OBSERVED | 105 |
| DECLARED_NOT_OBSERVED_IN_SAMPLE | 2 |
| OBSERVED_NOT_DECLARED | 0 |

## Largest observed interaction groups

| Consumer | Provider | Classification | Observations | Reported calls | p95 latency (ms) |
| --- | --- | --- | ---: | ---: | ---: |
| S021 | S030 | DECLARED_AND_OBSERVED | 13 | 3750 | 711 |
| S032 | S035 | DECLARED_AND_OBSERVED | 9 | 3193 | 573 |
| S051 | S017 | DECLARED_AND_OBSERVED | 11 | 3138 | 770 |
| S028 | S022 | DECLARED_AND_OBSERVED | 8 | 2873 | 709 |
| S039 | S034 | DECLARED_AND_OBSERVED | 11 | 2759 | 547 |
| S022 | S026 | DECLARED_AND_OBSERVED | 8 | 2729 | 793 |
| S041 | S044 | DECLARED_AND_OBSERVED | 10 | 2659 | 691 |
| S013 | S012 | DECLARED_AND_OBSERVED | 8 | 2633 | 645 |
| S053 | S054 | DECLARED_AND_OBSERVED | 9 | 2528 | 770 |
| S037 | S020 | DECLARED_AND_OBSERVED | 9 | 2486 | 761 |

## Status distribution

| Status | Observations | Reported calls grouped by observation status |
| --- | ---: | ---: |
| OK | 199 | 49592 |
| Retry | 195 | 47301 |
| Timeout | 206 | 49463 |
| Total | 600 | 146356 |

Status counts describe observations, not proven individual request outcomes.

## Latency summary

| Metric | Milliseconds |
| --- | ---: |
| Minimum | 1 |
| Maximum | 800 |
| Mean | 412.098 |
| Median | 406.5 |
| p95 (nearest-rank) | 763 |

These statistics describe observations, not necessarily individual calls.

## Candidate relationships requiring investigation

No OBSERVED_NOT_DECLARED pairs were found in this sample. This does not prove the declared graph is complete.

## Limitations

- The telemetry sample is bounded and synthetic; absence from it does not prove a dependency is unused, inactive, obsolete or nonexistent.
- An observed interaction is evidence, not a contractual dependency. No API, Data, Event or Auth contract is inferred.
- OBSERVED_NOT_DECLARED pairs are investigation candidates and are never inserted into the official R1-R6 graph.
- Status counts are observation counts. Reported calls are grouped by observation status, not individually reclassified.
- Latency is summarized over observations, not over individual requests.
- Timestamps remain local IST strings; first/last boundaries use the validated fixed-width format without UTC conversion.
- Results are simulated risk and architecture evidence for PS-04, not real outage predictions or real-world architecture discovery.
