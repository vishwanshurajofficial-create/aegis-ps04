# AEGIS 1.0 — Enterprise Engineering Intelligence Workspace

Deterministic, cycle-safe change-impact engine for the PS-04 rules R1-R6, with
strict participant-workbook ingestion, evidence-based telemetry reconciliation,
isolated compound counterfactuals, reproducible Change Proof artifacts,
deterministic synthetic graph stress tests, and a complete local-first React
workspace (Command Center, Architecture Explorer, Change Simulator, Intelligence
Explorer, Uncertainty Frontier, Scenario Laboratory, Change Proof Studio and the
Benchmark Console). Given a validated dependency dataset and a change ID, it
reports which consumers are affected, at what official risk, and through which
dependency path. Every scenario is evaluated by the official engine over a
cloned overlay; the source dataset is never mutated.

Local-first. No network calls, no LLM, no probability model.

## Requirements

- Node.js ^22.12.0 || ^24.0.0 || >=26.0.0 (verified on Node 24.21.0)
- npm (verified with npm 11.19.0)

## Commands

```bash
npm install
npm run typecheck     # strict TypeScript (backend + web), no emit
npm run build         # dist/ with declarations
npm run build:web     # web/dist static frontend
npm test              # full Vitest suite (backend + frontend)
npm run test:coverage # suite + V8 coverage report

# Local application (binds to 127.0.0.1 only)
npm run build && npm run build:web
npm run app -- --workbook /path/to/PS04_Before_It_Breaks.xlsx
# open http://127.0.0.1:5173

npm run build && npm run practice -- /path/to/PS04_Before_It_Breaks.xlsx
npm run build && npm run reconcile:telemetry -- /path/to/PS04_Before_It_Breaks.xlsx
npm run uncertainty:frontier -- /path/to/PS04_Before_It_Breaks.xlsx --change CH009
npm run counterfactual -- /path/to/PS04_Before_It_Breaks.xlsx --change CH009 --scenario scenarios/L097-hard-confirmed.json
npm run build && npm run change-proof -- --change CH009
npm run build && npm run change-proof -- --change CH009 --scenario scenarios/COMPOUND-001.json
npm run build && npm run benchmark:graph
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

## Uncertainty frontier

```ts
import { createUncertaintyFrontier } from "aegis-ps04";

const report = createUncertaintyFrontier(dataset).analyzeChange("CH009");
```

The frontier lists every R4-`Uncertain` dependency, keeps telemetry coverage as
separate context, and determines structural relevance from the same
state-expanded traversal used by the official engine. Each relevant edge gets one
isolated hypothetical promotion to `Hard` and `Confirmed`; all edges are never
promoted together. Outcomes distinguish an affected-set change, a risk change, a
path change, and `NO_CHANGE_TO_BEST_RESULT`. The latter is not an unreachable
finding: a stronger alternative path can dominate a relevant edge.

Run `npm run uncertainty:frontier -- <workbook> --change CH009` to write
`reports/uncertainty/CH009.json` and `.md`. See
[docs/uncertainty-frontier.md](docs/uncertainty-frontier.md).

## Counterfactual analysis

```ts
import { createCounterfactualEngine } from "aegis-ps04";

const result = createCounterfactualEngine(dataset).evaluate("CH009", scenario);
```

A scenario contains one or more `OVERRIDE_DEPENDENCY` and/or
`EXCLUDE_DEPENDENCY` operations. Overrides change only the named fields; omitted
fields preserve the original, explicit `null` simulates a missing/unknown value,
and endpoints cannot be reassigned. The overlay is a clone, so the original
dataset, official baseline, telemetry, and benchmark reports are untouched.
Every result is labeled `HYPOTHETICAL`.

Run `npm run counterfactual -- <workbook> --change CH009 --scenario ./scenario.json`
to write `reports/counterfactual/<scenarioId>.json` and `.md`. See
[docs/counterfactual-analysis.md](docs/counterfactual-analysis.md).

### Compound scenarios

A compound scenario applies all operations atomically to one cloned overlay
before a single official analysis. Operations are canonicalized by edge ID,
input order is immaterial, and validation rejects unknown, duplicate, or
contradictory operations before any overlay is built. `contractType: null`
keeps the dependency record but makes the contract unknown; `EXCLUDE_DEPENDENCY`
removes the edge entirely. These are different tests with different results.
See [docs/compound-scenarios.md](docs/compound-scenarios.md).

## Change Proof

```ts
import { createChangeProof, renderChangeProofMarkdown } from "aegis-ps04";

const proof = createChangeProof(dataset, "CH009", { scenario });
const markdown = renderChangeProofMarkdown(proof);
```

A proof contains the official baseline, optional counterfactual delta, every
assumption, original dependency evidence with telemetry context, uncertainty
evidence and gaps, deterministic recommendations, limitations, disclaimers, and
SHA-256 fingerprints. The CLI writes JSON and Markdown under
`reports/change-proofs/`; deterministic artifacts contain no timestamps. See
[docs/change-proof.md](docs/change-proof.md).

## Stress testing

```bash
npm run benchmark:graph -- --profile participant,small
```

The seeded generator builds 60/107, 1k/4k, 5k/20k, and 10k/40k datasets with
fan-out, chains, cycles, self-loops, null contracts, and a disconnected region.
The benchmark validates each dataset, checks repeated-analysis determinism and
delta equality, and records local timing and memory in
`reports/stress/graph-benchmark-runtime.json`. Synthetic results are not claims
about the participant workbook. See [docs/stress-testing.md](docs/stress-testing.md).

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

`CH009` Change Proof baseline is 20 affected: 0 High, 15 Degraded, 5 Uncertain,
maximum 5 hops. `COMPOUND-001` changes four of those to Degraded; the two
single-edge assumptions account for one and three of those changes respectively.
Removing the downstream `L101` contract changes nothing, removing the first-hop
`L008` contract removes all 20, and excluding `L097` removes four. Proofs and
fingerprints are in `reports/change-proofs/`; stress results are in
`reports/stress/`. These are simulated results, not outage predictions.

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
Telemetry reconciliation: [docs/telemetry-reconciliation.md](docs/telemetry-reconciliation.md).
Uncertainty frontier: [docs/uncertainty-frontier.md](docs/uncertainty-frontier.md).
Counterfactual analysis: [docs/counterfactual-analysis.md](docs/counterfactual-analysis.md).
Compound scenarios: [docs/compound-scenarios.md](docs/compound-scenarios.md).
Change Proof: [docs/change-proof.md](docs/change-proof.md).
Stress testing: [docs/stress-testing.md](docs/stress-testing.md).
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
src/intelligence/uncertainty/  frontier, scenarios, overlay, diff, counterfactual reports
src/intelligence/proof/         Change Proof evidence, recommendations, fingerprints, reports
src/intelligence/stress/        seeded synthetic graph generator and shapes
scripts/         practice, reconciliation, frontier, scenario, proof, and benchmark runners
reports/         practice, reconciliation, uncertainty, counterfactual, change proofs, stress, runtime
scenarios/       reproducible single-edge and compound scenario inputs
tests/           unit, integration, adversarial, differential, compound, proof, and stress tests
docs/            rules, workbook, telemetry, uncertainty, counterfactuals, compound, proof, stress, architecture, verification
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
- Frontier promotions, compound scenarios, and Change Proof counterfactuals are
  hypothetical. They do not change R4 facts, establish that an assumption is
  true, or authorize a production change.
- Proof fingerprints support artifact integrity and reproducibility. They are
  not an external cryptographic attestation and do not prove the inputs are
  correct.
- Stress graphs are synthetic. They are not a replica of the workbook, a
  production load test, or a latency guarantee. Runtime measurements are
  single-process local observations.
- Output is deterministic for the same validated dataset: impacts are sorted,
  edge lists are sorted, path tie-breaks are explicit, scenario operations are
  canonicalized, and deterministic reports contain no timestamps or random IDs.

## Test status

The AEGIS 1.0 delivery verification reported 210 tests across 22 files
passing. Reported coverage: 94.58% statements, 82.59% branches,
98.01% functions, and 95.62% lines. These figures describe the reported
delivery run and can be independently checked by running `npm test` and
`npm run test:coverage`.

## Development, AI-use, and reuse disclosure

- **Project development:** AEGIS was developed for the INNOVEDAM 2026
  PS-04 challenge. See Git history for the implementation commits.
- **AI-assisted development:** DeepAI Code with MiMo 2.6 Pro was used
  for coding assistance. ChatGPT was used for architecture guidance,
  technical assistance, testing walkthroughs, and demo preparation.
- **Design reference:** Anthropic's public Frontend Design skill was
  used as design guidance. Its files and Apache-2.0 license are included
  in `.agents/skills/frontend-design/`.
- **Reused project components:** Existing AEGIS CORE 0.1, DATA 0.2,
  and Intelligence 0.3A–0.3C modules were preserved and integrated.
- **Dataset:** The demonstration uses the simulated enterprise dataset
  supplied in the INNOVEDAM 2026 PS-04 participant pack. The confidential
  jury-only validation workbook was not used.

## License

Copyright 2026 Vishwanshu Raj.

The original AEGIS project source code, to the extent owned or controlled by
the copyright holder, is licensed under the Apache License, Version 2.0.

You may obtain a copy of the License at:

https://www.apache.org/licenses/LICENSE-2.0

See the [LICENSE](LICENSE) file for the full license text.

Third-party materials, including the Frontend Design skill under
`.agents/skills/frontend-design/`, retain their respective licenses and notices.

The INNOVEDAM 2026 PS-04 participant dataset and other organizer-provided
materials are not relicensed by this project and remain subject to their
applicable terms.
