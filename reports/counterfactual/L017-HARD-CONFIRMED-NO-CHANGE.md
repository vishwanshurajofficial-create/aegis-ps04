# AEGIS Counterfactual Analysis

Classification: `HYPOTHETICAL`. This report is a simulation, not a statement about production.

- Scenario: `L017-HARD-CONFIRMED-NO-CHANGE`
- Change: `CH009`
- Baseline affected components: 20
- Counterfactual affected components: 20
- Affected set changed: no
- Any risk changed: no
- Any path changed: no

## Assumptions

| Type | Edge | Reason | Overrides |
| --- | --- | --- | --- |
| OVERRIDE_DEPENDENCY | L017 | Hypothetically resolve this dependency as Hard and Confirmed | strength=Hard; evidence=Confirmed |

## Aggregate difference

| Metric | Before | After |
| --- | ---: | ---: |
| Affected components | 20 | 20 |
| High | 0 | 0 |
| Degraded | 15 | 15 |
| Uncertain | 5 | 5 |

## Limitations

- The scenario is hypothetical; it does not mutate the validated dataset or the official benchmark engine.
- Overrides change only the named dependency fields; all other records and telemetry stay unchanged.
- An excluded dependency is absent only from the overlay used for this scenario, never from the source dataset.
- These results are simulated risk evidence, not outage predictions or production change approval.
