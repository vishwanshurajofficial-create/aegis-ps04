# AEGIS INTELLIGENCE 0.3A

Deterministic, cycle-safe change-impact engine for the PS-04 rules R1-R6, with
strict participant-workbook ingestion and evidence-based telemetry
reconciliation. Given a validated dependency dataset and a change ID, it reports
which consumers are affected, at what official risk, and through which
dependency path. Separately, it compares declared directed pairs with observed
telemetry interactions without changing the official graph.

Local-first. No network calls, no dashboard, no LLM, no probability model.

## Requirements

- Node.js ^22.12.0 || ^24.0.0 || >=26.0.0 (verified on Node 24.21.0)
- npm (verified with npm 11.19.0)

## Commands

```bash
npm install
npm run typecheck     # strict TypeScript, no emit
npm run build         # dist/ with declarations
npm test              # full Vitest suite
npm run test:coverage # suite + V8 coverage report
npm run build && npm run practice -- /path/to/PS04_Before_It_Breaks.xlsx
npm run build && npm run reconcile:telemetry -- /path/to/PS04_Before_It_Breaks.xlsx
```

## Usage

`validateDataset` is the validation boundary for untrusted records. It checks
structure, enum values, duplicate IDs, rule completeness, and endpoint
referential integrity before anything is analyzed. The workbook adapter below
maps workbook rows into this same boundary.

```ts
import { createImpactEngine, validateDataset } from "aegis-ps04";

const dataset = validateDataset({
  components: [
    {
      component_id: "S001",
      name: "Orders API",
      domain: "Commerce",
      type: "API",
      criticality: "Tier 1",
      version: null,
      owner: null,
    },
    {
      component_id: "S002",
      name: "Checkout",
      domain: "Commerce",
      type: "Worker",
      criticality: "Tier 1",
      version: null,
      owner: null,
    },
  ],
  dependencies: [
    {
      edge_id: "L001",
      consumer_id: "S002",
      provider_id: "S001",
      contract_type: "API",
      strength: "Hard",
      evidence: "Confirmed",
    },
  ],
  changes: [
    {
      change_id: "CH001",
      component_id: "S001",
      change_type: "API incompatible",
      description: "Orders API removes v1",
      urgency: "Planned",
    },
  ],
  rules: [
    { rule: "R1", description: "Direction" },
    { rule: "R2", description: "First hop" },
    { rule: "R3", description: "Propagation" },
    { rule: "R4", description: "Edge risk" },
    { rule: "R5", description: "Path risk is weakest link; strongest path wins; root High. Cycles must terminate." },
    { rule: "R6", description: "Outputs are simulated risk exposure, not real outage predictions." },
  ],
});

const result = createImpactEngine(dataset).analyzeChange("CH001");
```

`telemetry` is optional and defaults to `[]`. It is validated for integrity but
never influences risk or creates dependencies.

## Workbook ingestion

`readParticipantWorkbook(path)` reads the five data sheets, validates their
exact headers and cell types, normalizes optional blanks to `null`, preserves
IST timestamp strings, and checks the published 60/107/600/36/6 row counts
before returning a `Dataset` through the same `validateDataset` boundary.
Merged cells, formulas, extra columns, missing sheets, and unknown endpoints
fail loudly with sheet/field context.

```ts
import { createImpactEngine, readParticipantWorkbook } from "aegis-ps04";

const dataset = readParticipantWorkbook("PS04_Before_It_Breaks.xlsx");
const result = createImpactEngine(dataset).analyzeChange("CH001");
```

See [docs/workbook.md](docs/workbook.md) for the sheet/column contract and
report definitions.

## Telemetry reconciliation

```ts
import { createTelemetryExplorer, reconcileTelemetry } from "aegis-ps04";

const report = reconcileTelemetry(dataset);
const evidence = createTelemetryExplorer(dataset)
  .getRelationshipEvidence("S002", "S001");
```

`reconcileTelemetry` compares exact directed `(consumer_id, provider_id)` pairs.
It classifies every pair as `DECLARED_AND_OBSERVED`,
`DECLARED_NOT_OBSERVED_IN_SAMPLE`, or `OBSERVED_NOT_DECLARED`. Parallel declared
edges are preserved; telemetry never invents a contract type, and an
observed-only pair never becomes an official graph edge. Missing observations
are sample gaps, not proof of a dead dependency.

The pure report and explorer are separate from `analyzeChange`. See
[docs/telemetry-reconciliation.md](docs/telemetry-reconciliation.md) for the
pair identity, aggregation, percentile, evidence, and isolation contract.

## Result shape

```ts
interface ChangeImpactResult {
  changeId: string;
  root: {                 // changed component, risk High, hopCount 0
    componentId: string;
    risk: "High";
    hopCount: 0;
    componentIds: string[];
    edgeIds: string[];
  };
  impacts: ImpactEntry[]; // affected consumers, sorted by componentId
  summary: {
    totalAffected: number;
    high: number;
    degraded: number;
    uncertain: number;
    maxHopCount: number;
  };
  semantics: {
    direction: "provider-to-consumer";
    pathRule: "weakest-edge";
    alternativePathRule: "strongest-path-wins";
    outagePrediction: false;
  };
}
```

Each `ImpactEntry` carries `componentId`, `risk`, `hopCount`,
`componentIds`, `edgeIds`, and the original `pathDependencies`.
The root is reported separately and is never counted in `impacts`.

## Practice run

The participant workbook produced 79 affected consumer entries across 36
changes: 12 High, 38 Degraded, and 29 Uncertain. Maximum propagation depth was
5. 22 changes had zero affected consumers, 25 components had no exposed
consumers, and the dependency graph contained two cycles (S032/S037 and
S042/S047). These are simulated R1-R6 results, not outage predictions.

The deterministic full result set is written to
`reports/practice-results.json`; observed timing and memory are in
`reports/practice-runtime.json`. The latter is a measurement, not reproducible
content.

Telemetry reconciliation of the same workbook found 107 declared directed
pairs, 105 observed directed pairs, and 600 observations. Of the 107 pairs, 105
were `DECLARED_AND_OBSERVED` and 2 were `DECLARED_NOT_OBSERVED_IN_SAMPLE`
(`S007 -> S005` via `L010`, and `S053 -> S056` via `L099`). This sample contained
no `OBSERVED_NOT_DECLARED` pairs. The deterministic report is
`reports/telemetry-reconciliation.json`; the human-readable report is
`reports/telemetry-reconciliation.md`.

## Rules implemented

| Rule | Behavior |
| --- | --- |
| R1 | Traverse provider -> consumer only. |
| R2 | First hop must match the change contract. |
| R3 | After hop one, all contract types (including blank) propagate. |
| R4 | Edge risk from strength/evidence with the documented precedence. |
| R5 | Path risk is the weakest edge; the strongest path wins; the root is always High and is reported outside impacts. |
| R6 | Outputs are simulated risk exposure, not real outage predictions. |

Telemetry reconciliation is evidence-based analysis of the supplied synthetic
dependency and telemetry records. It is not architecture discovery and does not
alter R1-R6.

Full details: [docs/rules.md](docs/rules.md).
Workbook contract and report definitions: [docs/workbook.md](docs/workbook.md).
Architecture and trade-offs: [docs/architecture.md](docs/architecture.md).
Verification evidence: [docs/verification.md](docs/verification.md).

## Layout

```text
src/domain/      types, risk vocabulary, change mapping, typed errors
src/validation/  Zod schemas, rule-set checks, dataset integrity
src/graph/       adjacency, graph build, state-expanded BFS
src/engine/      edge risk, change normalization, path selection, analysis
src/workbook/    strict XLSX -> Dataset adapter, participant count check
src/practice/    deterministic practice totals, cycles, report shape
src/intelligence/telemetry/  pair reconciliation, aggregates, explorer, reports
scripts/         practice and reconciliation runners
reports/         practice results, reconciliation results, observed runtime
tests/           unit, integration, adversarial, differential tests
docs/            rules, workbook, telemetry reconciliation, architecture, verification
```

## Scope and limitations

- The workbook adapter pins the published sheet names, headers, and
  60/107/600/36/6 row counts. A different participant pack or updated workbook
  needs a deliberate adapter change, not silent coercion.
- No fixture record is a claim about the real workbook. Cycle fixtures use the
  mandated IDs S032/S037/S042/S047 and edges L056/L062/L076/L082 only to prove
  termination; their attributes are synthetic.
- `JURY_ONLY_Validation.xlsx` was not read or used.
- Criticality, owner, version, urgency, and telemetry are carried through
  validation but excluded from official risk by design.
- Telemetry reconciliation is evidence-based reconciliation of the supplied
  synthetic dependency and telemetry records, not real-world architecture
  discovery. `OBSERVED_NOT_DECLARED` pairs are candidates only.
- Output is deterministic for the same validated dataset: impacts are sorted,
  edge lists are sorted, and path tie-breaks are explicit.

## Test status

132 tests across 15 files pass. Coverage: 95.00% statements, 79.59% branches,
99.24% functions, 97.09% lines. The remaining uncovered lines are mostly
defensive internal guards; see docs/verification.md.

## License

UNLICENSED, private repository.
