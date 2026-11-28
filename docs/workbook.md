# Workbook ingestion (data foundation 0.2)

The adapter reads the participant workbook `PS04_Before_It_Breaks.xlsx` in the
INNOVEDAM 2026 participant pack. The workbook contains a `Readme` sheet and five
data sheets. Only the five data sheets are imported; `Readme` is documentation.

## Expected sheets

| Sheet | Data rows | Columns (exact order) |
| --- | ---: | --- |
| `Components` | 60 | `component_id`, `name`, `domain`, `type`, `criticality`, `version`, `owner` |
| `Dependencies` | 107 | `edge_id`, `consumer_id`, `provider_id`, `contract_type`, `strength`, `evidence` |
| `Telemetry` | 600 | `observation_id`, `timestamp`, `consumer_id`, `provider_id`, `calls`, `status`, `latency_ms` |
| `Changes` | 36 | `change_id`, `component_id`, `change_type`, `description`, `urgency` |
| `Rules` | 6 | `rule`, `description` |

`readParticipantWorkbook` pins those five row counts. `readWorkbook` performs
the structural checks without the count pin so it can be tested with small
fixtures.

## Import rules

- Sheet names and headers must match exactly; column order is not guessed.
- Merged cells and formula cells are rejected.
- Required text and numeric cells must have the expected Excel type.
- Optional text cells (`version`, `owner`, `contract_type`, `strength`,
  `evidence`) become `null` when blank; required blanks fail.
- Timestamps stay local IST strings (`YYYY-MM-DD HH:MM:SS`); no timezone or
  date conversion is performed.
- The mapped records still pass `validateDataset`, so enum values, duplicate
  IDs, endpoint resolution, and R1-R6 completeness are checked by the same
  boundary as any other input.
- Telemetry is imported and validated but never contributes to risk, paths,
  or edges.

## Practice reports

```bash
npm run build
npm run practice -- /path/to/PS04_Before_It_Breaks.xlsx
```

The command writes:

- `reports/practice-results.json` - deterministic full results for all 36
  changes, aggregate counts, unreachable changes, cycles, and components with
  no consumers.
- `reports/practice-runtime.json` - observed load/analysis timing and memory;
  these values are measurements, not deterministic output.

In the report, a component has no exposed consumers when it is not the
`provider_id` of any dependency. Dependency cycles are strongly connected
components plus self-loops. An unreachable change is a change with zero
affected consumers, not an error.
