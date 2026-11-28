# AEGIS CORE 0.1

Deterministic, cycle-safe change-impact engine for the PS-04 rules R1-R6.
Given a validated dependency dataset and a change ID, it reports which consumers
are affected, at what official risk, and through which dependency path.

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
```

## Usage

`validateDataset` is the only supported entry point for untrusted records. It
checks structure, enum values, duplicate IDs, rule completeness, and endpoint
referential integrity before anything is analyzed.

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
    { rule: "R5", description: "Path risk" },
    { rule: "R6", description: "Root" },
  ],
});

const result = createImpactEngine(dataset).analyzeChange("CH001");
```

`telemetry` is optional and defaults to `[]`. It is validated for integrity but
never influences risk or creates dependencies.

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

## Rules implemented

| Rule | Behavior |
| --- | --- |
| R1 | Traverse provider -> consumer only. |
| R2 | First hop must match the change contract. |
| R3 | After hop one, all contract types (including blank) propagate. |
| R4 | Edge risk from strength/evidence with the documented precedence. |
| R5 | Path risk is the weakest edge; the strongest path wins. |
| R6 | Root is always High and is reported outside impacts. |

Full details: [docs/rules.md](docs/rules.md).
Architecture and trade-offs: [docs/architecture.md](docs/architecture.md).
Verification evidence: [docs/verification.md](docs/verification.md).

## Layout

```text
src/domain/      types, risk vocabulary, change mapping, typed errors
src/validation/  Zod schemas, rule-set checks, dataset integrity
src/graph/       adjacency, graph build, state-expanded BFS
src/engine/      edge risk, change normalization, path selection, analysis
tests/           unit, integration, adversarial, differential tests
docs/            rules, architecture, verification
```

## Scope and limitations

- The repository ships no workbook reader. A future adapter must map workbook
  rows to the documented record shapes; this version deliberately does not
  guess sheet names or column layouts.
- No fixture record is a claim about the real workbook. Cycle fixtures use the
  mandated IDs S032/S037/S042/S047 and edges L056/L062/L076/L082 only to prove
  termination; their attributes are synthetic.
- `JURY_ONLY_Validation.xlsx` was not read or used.
- Criticality, owner, version, urgency, and telemetry are carried through
  validation but excluded from official risk by design.
- Output is deterministic for the same validated dataset: impacts are sorted,
  edge lists are sorted, and path tie-breaks are explicit.

## Test status

102 tests across 12 files pass. Coverage: 97.35% statements, 87.17% branches,
100% functions, 99% lines. The remaining uncovered lines are defensive
internal guards that a valid graph cannot reach; see docs/verification.md.

## License

UNLICENSED, private repository.
