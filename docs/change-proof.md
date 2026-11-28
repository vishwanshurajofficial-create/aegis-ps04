# Change Proof

A Change Proof is a deterministic, self-contained engineering artifact for one
change. It joins the official baseline, an optional compound counterfactual,
the R4 uncertainty frontier, telemetry reconciliation evidence, assumptions,
recommendations, limitations, disclaimers, and SHA-256 fingerprints.

```ts
import { createChangeProof, renderChangeProofMarkdown } from "aegis-ps04";

const baseline = createChangeProof(dataset, "CH009");
const hypothetical = createChangeProof(dataset, "CH009", {
  scenario: {
    scenarioId: "COMPOUND-001",
    title: "Compound proof",
    description: "Fixture compound scenario",
    operations: [
      { type: "OVERRIDE_DEPENDENCY", edgeId: "L097",
        assumptionReason: "Promote L097",
        overrides: { strength: "Hard", evidence: "Confirmed" } },
    ],
  },
});

const markdown = renderChangeProofMarkdown(hypothetical);
```

The API throws `AegisError` for an unknown change and
`ScenarioValidationError` for an invalid scenario. It never writes files; the
CLI does that.

## CLI and artifacts

```bash
npm run build
npm run change-proof -- --change CH009
npm run change-proof -- --change CH009 --scenario scenarios/COMPOUND-001.json
```

The workbook may be positional or `--workbook`; `PS04_WORKBOOK` is a fallback.
Without either, the CLI uses the participant-pack path under `Downloads`. It
writes:

- `reports/change-proofs/<CHANGE>-baseline.{json,md}` for no scenario;
- `reports/change-proofs/<CHANGE>-<SCENARIO-ID>.{json,md}` for a scenario;
- `reports/change-proofs/<stem>-runtime.json` for local timing only.

The scenario ID is preserved, so `L097-HARD-CONFIRMED` produces an uppercase
file stem. JSON is the machine-readable proof; Markdown is the same proof in 12
sections. Neither deterministic artifact contains a timestamp or random ID.
The runtime file is explicitly separate and is not reproducible.

## Evidence contract

The proof uses the official `createImpactEngine(overlay).analyzeChange` result
as its only analysis oracle. It does not reimplement path selection or risk.

| Section | Source |
| --- | --- |
| Baseline and counterfactual | Official engine results; counterfactual is `HYPOTHETICAL`. |
| Assumptions | The validated operations; omitted fields are absent, explicit null is retained. |
| Affected dependency evidence | The original `Dependency` records for every edge on every reported path, with exact telemetry evidence for that directed pair. |
| Uncertainty evidence | The 0.3B frontier: every R4-uncertain edge, reasons, relevance, outcome, difference count, telemetry. |
| Telemetry gaps | All reconciliation relationships: declared-not-observed and observed-not-declared pairs. |
| Recommendations | Deterministic rules over the analyzed result, frontier, assumptions, and telemetry gaps. |
| Limitations and disclaimers | Fixed literals; hypothetical proofs add one assumption-specific limitation. |

Original dependency records are never rewritten to scenario values. If a
scenario promotes `L097` to Hard/Confirmed, the evidence table still reports the
source record (`Unknown`, `Inferred`) and separately reports the assumption.
This keeps facts and hypotheses auditable.

## Recommendations

Recommendations have semantic IDs and are sorted by ID. They are engineering
prompts, not actions or approvals.

| ID | Trigger | Priority |
| --- | --- | --- |
| `REC-CONTRACT-COMPATIBILITY` | Any High impact | HIGH |
| `REC-FALLBACK-VALIDATION` | Any Degraded impact | MEDIUM |
| `REC-DEPENDENCY-CLARIFICATION` | Any Uncertain impact or relevant uncertain frontier edge | MEDIUM |
| `REC-CONTRACT-RECLASSIFICATION` | Scenario changes/removes a contract | MEDIUM |
| `REC-DEPENDENCY-EXCLUSION` | Scenario excludes a whole dependency | HIGH |
| `REC-OBSERVATION-WINDOW` | Declared relationship has no observation in the sample | LOW |
| `REC-UNDECLARED-INTERACTION` | Observation has no declared relationship | MEDIUM |

The observation-window recommendation is a coverage prompt, not proof that a
dependency is dead. The undeclared-interaction recommendation is a candidate
investigation, not a new edge.

## Fingerprints

All fingerprints use SHA-256 over a canonical JSON encoding: object keys are
sorted, record arrays are sorted by stable IDs, undefined object members are
omitted, and arrays preserve their semantic order after scenario operations are
sorted by edge ID and type.

| Fingerprint | Input |
| --- | --- |
| Dataset | Components by ID, dependencies by edge ID, changes by ID, rules by rule ID, telemetry by observation ID. |
| Rules | Rule records by rule ID. |
| Scenario | Scenario ID, title, description, canonical operations. |
| Analysis | Dataset/rules/scenario fingerprints, change, baseline, counterfactual, delta, assumptions. |

Reproducibility means the same validated dataset, rules, change, and scenario
produce the same `analysisFingerprint`. It does not prove that the inputs are
correct or that the scenario is true. It is also not an external cryptographic
attestation.

## Actual CH009 proofs

Recorded on the participant workbook. Baseline: 20 affected, 0 High / 15
Degraded / 5 Uncertain, maximum 5 hops.

| Artifact | Affected | Delta | `analysisFingerprint` |
| --- | ---: | --- | --- |
| baseline | 20 | - | `b6122e5030808c0ab2f33c65380784adf532596afd6a55f1cafae73a9e2792c5` |
| `L030-HARD-CONFIRMED` | 20 | S018 Uncertain -> Degraded | `59c884da4478183cc87b8f3911b861210c7abc0c3523bc4970224f4569a83198` |
| `L097-HARD-CONFIRMED` | 20 | S052, S058, S059 Uncertain -> Degraded | `d8bd335b1a2d3aae9680ab09bee3c9bf7d2e16d5e092a55797e3d909a9625c33` |
| `COMPOUND-001` | 20 | 4 risk changes | `718baa6a88bec3587096fc93e47105f7ff7b43389266faaa6faa76e0c665cf8f` |
| `COMPOUND-002` | 20 | 4 risk changes | `905e936c486302c4e4d349229aa14c978e61e7c6dd57d6e8f9e6d3e47b9633b2` |
| `L101-CONTRACT-REMOVED` | 20 | none | `3a17c2ae387ca326241c78a6977b2c2e35867a61d0963dbd13d5a1d7fac2cea3` |
| `L008-CONTRACT-REMOVED` | 0 | 20 removed | `543178e92da847fc60d96c8aa1cee8459e3fe3d75aa1143e5ff65f1aa8c21341` |
| `L097-EXCLUDED` | 16 | 4 removed | `5ec278e7455bff4f332c287f6bf224d07810c324c72e895e28cb39ee9c44918a` |
| `L017-HARD-CONFIRMED-NO-CHANGE` | 20 | none | `4a4372c33aa0cdabfe62eb7a9a1a00b84d6cc94e37429d4a4f25897c469678bd` |

Dataset fingerprint for every proof above is
`6198a3c994dc96bb8f35d007567230a1724fd6bf51c178b9dfe68f18192a5040`; rules
fingerprint is
`46325a788aa5db886b61d1d121d6f2332580be846320e51cae33c7042522f8ed`.

## Disclaimers and limitations

Every proof states: simulated risk exposure yes; real outage prediction no;
scenario assumptions are facts no; automatic deployment approval no. The
baseline is evidence about the supplied records and rules, not proof that the
records are complete. Telemetry is sample-bounded. Recommendations require human
validation. No jury or hidden validation data was read.
