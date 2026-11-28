# AEGIS Change Proof — CH009 (HYPOTHETICAL)

Deterministic hypothetical engineering assessment. Scenario assumptions are not source records.

## 1. Executive summary

- Change: `CH009` on `S006` (Event incompatible, Emergency)
- Proof type: `HYPOTHETICAL`
- Baseline affected components: 20
- Assessed High / Degraded / Uncertain: 0 / 19 / 1
- Recommendations: 4
- R4-uncertain dependencies: 33 total, 6 relevant

## 2. Change definition

| Field | Value |
| --- | --- |
| Change ID | CH009 |
| Component | S006 |
| Type | Event incompatible |
| Urgency | Emergency |
| Description | Proposed change to S006: Event incompatible. |

## 3. Baseline results

Baseline affected components: 20

| Component | Risk | Hops | Selected component path |
| --- | --- | ---: | --- |
| S007 | Degraded | 1 | S006 -> S007 |
| S009 | Degraded | 2 | S006 -> S007 -> S009 |
| S011 | Degraded | 2 | S006 -> S007 -> S011 |
| S012 | Degraded | 3 | S006 -> S007 -> S017 -> S012 |
| S013 | Degraded | 4 | S006 -> S007 -> S017 -> S012 -> S013 |
| S017 | Degraded | 2 | S006 -> S007 -> S017 |
| S018 | Uncertain | 3 | S006 -> S007 -> S017 -> S018 |
| S027 | Degraded | 3 | S006 -> S007 -> S017 -> S027 |
| S031 | Degraded | 4 | S006 -> S007 -> S017 -> S027 -> S031 |
| S039 | Degraded | 4 | S006 -> S007 -> S017 -> S027 -> S039 |
| S041 | Degraded | 4 | S006 -> S007 -> S017 -> S012 -> S041 |
| S042 | Degraded | 5 | S006 -> S007 -> S017 -> S012 -> S047 -> S042 |
| S043 | Degraded | 5 | S006 -> S007 -> S017 -> S012 -> S047 -> S043 |
| S047 | Degraded | 4 | S006 -> S007 -> S017 -> S012 -> S047 |
| S049 | Degraded | 5 | S006 -> S007 -> S017 -> S012 -> S047 -> S049 |
| S051 | Degraded | 3 | S006 -> S007 -> S017 -> S051 |
| S052 | Uncertain | 3 | S006 -> S007 -> S017 -> S052 |
| S057 | Uncertain | 4 | S006 -> S007 -> S017 -> S052 -> S057 |
| S058 | Uncertain | 4 | S006 -> S007 -> S017 -> S052 -> S058 |
| S059 | Uncertain | 4 | S006 -> S007 -> S017 -> S052 -> S059 |

## 4. Hypothetical assumptions

| Type | Edge | Overrides | Reason |
| --- | --- | --- | --- |
| OVERRIDE_DEPENDENCY | L030 | strength=Hard, evidence=Confirmed | Hypothetically resolve L030 as Hard and Confirmed |
| OVERRIDE_DEPENDENCY | L097 | strength=Hard, evidence=Confirmed | Hypothetically resolve L097 as Hard and Confirmed |
| OVERRIDE_DEPENDENCY | L101 | contractType=null | Hypothetically remove the L101 contract classification |

## 5. Counterfactual results

Counterfactual affected components: 20

| Component | Risk | Hops | Selected component path |
| --- | --- | ---: | --- |
| S007 | Degraded | 1 | S006 -> S007 |
| S009 | Degraded | 2 | S006 -> S007 -> S009 |
| S011 | Degraded | 2 | S006 -> S007 -> S011 |
| S012 | Degraded | 3 | S006 -> S007 -> S017 -> S012 |
| S013 | Degraded | 4 | S006 -> S007 -> S017 -> S012 -> S013 |
| S017 | Degraded | 2 | S006 -> S007 -> S017 |
| S018 | Degraded | 3 | S006 -> S007 -> S017 -> S018 |
| S027 | Degraded | 3 | S006 -> S007 -> S017 -> S027 |
| S031 | Degraded | 4 | S006 -> S007 -> S017 -> S027 -> S031 |
| S039 | Degraded | 4 | S006 -> S007 -> S017 -> S027 -> S039 |
| S041 | Degraded | 4 | S006 -> S007 -> S017 -> S012 -> S041 |
| S042 | Degraded | 5 | S006 -> S007 -> S017 -> S012 -> S047 -> S042 |
| S043 | Degraded | 5 | S006 -> S007 -> S017 -> S012 -> S047 -> S043 |
| S047 | Degraded | 4 | S006 -> S007 -> S017 -> S012 -> S047 |
| S049 | Degraded | 5 | S006 -> S007 -> S017 -> S012 -> S047 -> S049 |
| S051 | Degraded | 3 | S006 -> S007 -> S017 -> S051 |
| S052 | Degraded | 3 | S006 -> S007 -> S017 -> S052 |
| S057 | Uncertain | 4 | S006 -> S007 -> S017 -> S052 -> S057 |
| S058 | Degraded | 4 | S006 -> S007 -> S017 -> S052 -> S058 |
| S059 | Degraded | 4 | S006 -> S007 -> S017 -> S052 -> S059 |

## 6. Impact differences

| Metric | Baseline | Hypothetical |
| --- | ---: | ---: |
| Affected components | 20 | 20 |
| High | 0 | 0 |
| Degraded | 15 | 19 |
| Uncertain | 5 | 1 |
| Added | - | 0 |
| Removed | 0 | - |
| Risk changes | - | 4 |
| Path changes | - | 0 |

### Risk transitions

| Component | Before | After |
| --- | --- | --- |
| S018 | Uncertain | Degraded |
| S052 | Uncertain | Degraded |
| S058 | Uncertain | Degraded |
| S059 | Uncertain | Degraded |

## 7. Dependency evidence

### Baseline dependency evidence

#### S007 — Degraded, 1 hop(s)

Path: `S006 -> S007`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |

#### S009 — Degraded, 2 hop(s)

Path: `S006 -> S007 -> S009`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L015 | S007 -> S009 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S011 — Degraded, 2 hop(s)

Path: `S006 -> S007 -> S011`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L018 | S007 -> S011 | API | Hard | Observed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S012 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S012`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S013 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S013`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L025 | S012 -> S013 | API | Soft | Confirmed | DECLARED_AND_OBSERVED / 8 observation(s) |

#### S017 — Degraded, 2 hop(s)

Path: `S006 -> S007 -> S017`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |

#### S018 — Uncertain, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S018`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L030 | S017 -> S018 | API | Hard | Inferred | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S027 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S027`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L046 | S017 -> S027 | API | Hard | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S031 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S027 -> S031`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L046 | S017 -> S027 | API | Hard | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L055 | S027 -> S031 | API | Hard | Observed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S039 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S027 -> S039`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L046 | S017 -> S027 | API | Hard | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L071 | S027 -> S039 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |

#### S041 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S041`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L075 | S012 -> S041 | API | Soft | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |

#### S042 — Degraded, 5 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047 -> S042`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |
| L076 | S047 -> S042 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S043 — Degraded, 5 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047 -> S043`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |
| L080 | S047 -> S043 | API | Soft | Observed | DECLARED_AND_OBSERVED / 8 observation(s) |

#### S047 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |

#### S049 — Degraded, 5 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047 -> S049`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |
| L087 | S047 -> S049 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S051 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S051`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L093 | S017 -> S051 | API | Hard | Observed | DECLARED_AND_OBSERVED / 11 observation(s) |

#### S052 — Uncertain, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S052`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S057 — Uncertain, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S052 -> S057`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L101 | S052 -> S057 | API | Hard | Inferred | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S058 — Uncertain, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S052 -> S058`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L104 | S052 -> S058 | Data | Soft | Observed | DECLARED_AND_OBSERVED / 1 observation(s) |

#### S059 — Uncertain, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S052 -> S059`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L106 | S052 -> S059 | Event | Hard | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |

### Hypothetical dependency evidence

#### S007 — Degraded, 1 hop(s)

Path: `S006 -> S007`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |

#### S009 — Degraded, 2 hop(s)

Path: `S006 -> S007 -> S009`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L015 | S007 -> S009 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S011 — Degraded, 2 hop(s)

Path: `S006 -> S007 -> S011`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L018 | S007 -> S011 | API | Hard | Observed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S012 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S012`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S013 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S013`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L025 | S012 -> S013 | API | Soft | Confirmed | DECLARED_AND_OBSERVED / 8 observation(s) |

#### S017 — Degraded, 2 hop(s)

Path: `S006 -> S007 -> S017`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |

#### S018 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S018`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L030 | S017 -> S018 | API | Hard | Inferred | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S027 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S027`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L046 | S017 -> S027 | API | Hard | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S031 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S027 -> S031`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L046 | S017 -> S027 | API | Hard | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L055 | S027 -> S031 | API | Hard | Observed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S039 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S027 -> S039`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L046 | S017 -> S027 | API | Hard | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L071 | S027 -> S039 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |

#### S041 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S041`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L075 | S012 -> S041 | API | Soft | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |

#### S042 — Degraded, 5 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047 -> S042`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |
| L076 | S047 -> S042 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S043 — Degraded, 5 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047 -> S043`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |
| L080 | S047 -> S043 | API | Soft | Observed | DECLARED_AND_OBSERVED / 8 observation(s) |

#### S047 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |

#### S049 — Degraded, 5 hop(s)

Path: `S006 -> S007 -> S017 -> S012 -> S047 -> S049`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L020 | S017 -> S012 | API | Hard | Confirmed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L084 | S012 -> S047 | API | Hard | Observed | DECLARED_AND_OBSERVED / 4 observation(s) |
| L087 | S047 -> S049 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 5 observation(s) |

#### S051 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S051`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L093 | S017 -> S051 | API | Hard | Observed | DECLARED_AND_OBSERVED / 11 observation(s) |

#### S052 — Degraded, 3 hop(s)

Path: `S006 -> S007 -> S017 -> S052`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S057 — Uncertain, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S052 -> S057`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L101 | S052 -> S057 | API | Hard | Inferred | DECLARED_AND_OBSERVED / 6 observation(s) |

#### S058 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S052 -> S058`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L104 | S052 -> S058 | Data | Soft | Observed | DECLARED_AND_OBSERVED / 1 observation(s) |

#### S059 — Degraded, 4 hop(s)

Path: `S006 -> S007 -> S017 -> S052 -> S059`

| Edge | Direction | Contract | Strength | Evidence | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L008 | S006 -> S007 | Event | Soft | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |
| L029 | S007 -> S017 | API | Hard | Observed | DECLARED_AND_OBSERVED / 10 observation(s) |
| L097 | S017 -> S052 | API | Unknown | Observed | DECLARED_AND_OBSERVED / 6 observation(s) |
| L106 | S052 -> S059 | Event | Hard | Confirmed | DECLARED_AND_OBSERVED / 7 observation(s) |

## 8. Telemetry context

### R4-uncertain dependencies

| Edge | Direction | Reasons | Relevant | Outcome | Telemetry |
| --- | --- | --- | --- | --- | --- |
| L097 | S017 -> S052 | UNKNOWN_STRENGTH | yes | CHANGES_RISK | DECLARED_AND_OBSERVED / 6 observation(s) |
| L030 | S017 -> S018 | INFERRED_EVIDENCE | yes | CHANGES_RISK | DECLARED_AND_OBSERVED / 6 observation(s) |
| L079 | S012 -> S042 | UNKNOWN_STRENGTH | yes | CHANGES_PATH | DECLARED_AND_OBSERVED / 3 observation(s) |
| L090 | S027 -> S049 | UNKNOWN_STRENGTH | yes | CHANGES_PATH | DECLARED_AND_OBSERVED / 6 observation(s) |
| L017 | S017 -> S011 | INFERRED_EVIDENCE | yes | NO_CHANGE_TO_BEST_RESULT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L101 | S052 -> S057 | INFERRED_EVIDENCE | yes | NO_CHANGE_TO_BEST_RESULT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L001 | S010 -> S001 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 9 observation(s) |
| L009 | S004 -> S007 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L011 | S006 -> S008 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L014 | S004 -> S009 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 4 observation(s) |
| L021 | S016 -> S012 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 4 observation(s) |
| L022 | S020 -> S012 | UNKNOWN_STRENGTH | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 3 observation(s) |
| L023 | S020 -> S013 | UNKNOWN_STRENGTH | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 7 observation(s) |
| L027 | S020 -> S017 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 5 observation(s) |
| L031 | S020 -> S018 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 3 observation(s) |
| L032 | S016 -> S019 | UNKNOWN_STRENGTH, INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 1 observation(s) |
| L035 | S022 -> S021 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 3 observation(s) |
| L039 | S025 -> S022 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 5 observation(s) |
| L040 | S024 -> S022 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 4 observation(s) |
| L041 | S026 -> S023 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 1 observation(s) |
| L047 | S022 -> S028 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 8 observation(s) |
| L049 | S025 -> S029 | UNKNOWN_STRENGTH | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L051 | S030 -> S029 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 4 observation(s) |
| L052 | S020 -> S029 | UNKNOWN_STRENGTH | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L054 | S040 -> S031 | UNKNOWN_STRENGTH, INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 4 observation(s) |
| L056 | S037 -> S032 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 2 observation(s) |
| L064 | S040 -> S037 | UNKNOWN_STRENGTH, INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 3 observation(s) |
| L072 | S044 -> S041 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 10 observation(s) |
| L083 | S044 -> S047 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 5 observation(s) |
| L086 | S044 -> S048 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 8 observation(s) |
| L088 | S044 -> S049 | UNKNOWN_STRENGTH | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 6 observation(s) |
| L094 | S060 -> S052 | UNKNOWN_STRENGTH | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 2 observation(s) |
| L100 | S056 -> S057 | INFERRED_EVIDENCE | no | NOT_RELEVANT | DECLARED_AND_OBSERVED / 8 observation(s) |

### Declared but not observed in this sample

- S007 -> S005: L010 (0 observations)
- S053 -> S056: L099 (0 observations)

### Observed but not declared

None.

## 9. Recommendations

| ID | Category | Priority | Rationale | Components | Edges | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| REC-CONTRACT-RECLASSIFICATION | CONTRACT_RECLASSIFICATION | MEDIUM | The scenario changes or removes contract classifications. Validate the intended contract type and consumer/provider expectations before acting on the simulation. |  | L101 | L101 |
| REC-DEPENDENCY-CLARIFICATION | DEPENDENCY_CLARIFICATION | MEDIUM | Uncertain dependencies or outcomes remain. Clarify dependency ownership, contract type, strength, or evidence before relying on this result. | S011, S018, S042, S049, S052, S057 | L008, L017, L029, L030, L079, L090, L097, L101 | L017, L030, L079, L090, L097, L101 |
| REC-FALLBACK-VALIDATION | OPTIONAL_DEPENDENCY_FALLBACK | MEDIUM | Degraded impacts traverse the listed dependency paths. Validate optional-dependency behavior and fallback handling for those consumers. | S007, S009, S011, S012, S013, S017, S018, S027, S031, S039, S041, S042, S043, S047, S049, S051, S052, S058, S059 | L008, L015, L018, L020, L025, L029, L030, L046, L055, L071, L075, L076, L080, L084, L087, L093, L097, L104, L106 | L008, L015, L018, L020, L025, L029, L030, L046, L055, L071, L075, L076, L080, L084, L087, L093, L097, L104, L106 |
| REC-OBSERVATION-WINDOW | OBSERVATION_WINDOW | LOW | The supplied telemetry sample has declared relationships without observations. Check the observation window and instrumentation before treating those relationships as inactive. | S005, S007, S053, S056 | L010, L099 | L010, L099 |

## 10. Limitations

- This proof evaluates the supplied dataset with the official R1-R6 engine; it does not prove the source data is complete or correct.
- Risk levels are deterministic triage signals, not probabilities or real-outage predictions.
- Telemetry coverage is sample-bounded and never changes official risk or dependency facts.
- Fingerprints support artifact integrity and reproducibility; they are not an external cryptographic attestation.
- Recommendations are deterministic engineering prompts; a human must validate scope and approve changes.
- The counterfactual is HYPOTHETICAL; its assumptions are not source records and do not establish that the assumed values are true.

## 11. Reproducibility fingerprints

| Artifact | SHA-256 |
| --- | --- |
| Dataset | `6198a3c994dc96bb8f35d007567230a1724fd6bf51c178b9dfe68f18192a5040` |
| Rules | `46325a788aa5db886b61d1d121d6f2332580be846320e51cae33c7042522f8ed` |
| Scenario | `35298e54b84f314a07c85c108ac7ee5993b8cede63109ff77236cffa6beab7ab` |
| Analysis | `718baa6a88bec3587096fc93e47105f7ff7b43389266faaa6faa76e0c665cf8f` |

Fingerprint hashes support artifact integrity and reproducibility. They are not an external cryptographic attestation and do not prove that the underlying data is correct.

## 12. Simulation disclaimer

- Simulated risk exposure: yes
- Real outage prediction: no
- Scenario assumptions are facts: no
- Automatic deployment approval: no
