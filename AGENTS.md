# AGENTS.md

Operating notes for future contributors and coding agents.

## Hard rules

- Never invent or "fix" dataset records. If the source is missing, fail loudly.
- Never read or derive answers from `JURY_ONLY_Validation.xlsx`.
- Do not hardcode expected answers for specific component, edge, or change IDs.
- Telemetry may never influence official risk or create edges.
- Telemetry reconciliation may read telemetry and dependencies but must never mutate the Dataset, insert observed pairs into the official graph, or change `analyzeChange` output.
- An observed interaction is evidence, not a contractual dependency.
- Criticality, owner, urgency, and version are metadata, not risk inputs.
- Counterfactual scenarios may never mutate the source Dataset, telemetry, graph, or official benchmark reports. They operate on a cloned overlay only.
- A scenario result is `HYPOTHETICAL`, never a dataset fact or production prediction. Omitted override fields preserve originals; explicit `null` simulates missing/unknown.
- Keep R4 uncertainty, telemetry coverage, and counterfactual assumptions separate. Do not merge them into a confidence score.
- Compound operations are atomic and canonicalized by edge ID. Never apply a partially valid scenario or use a second analysis oracle. `contractType: null` is not `EXCLUDE_DEPENDENCY`.
- Change Proof evidence must use original dependency records and exact telemetry pairs; hypotheses belong only in assumptions. Fingerprints must be reproducible and deterministic reports must not contain clocks or random IDs.
- Synthetic stress graphs must pass `validateDataset`, use a seeded PRNG, respect the declared allocation safeguards, and never be presented as the participant workbook.
- Do not claim that synthetic fixtures reproduce the real PS-04 workbook.

## Required commands before declaring work complete

```bash
npm run typecheck
npm run build
npm run build:web
npm test
npm run test:coverage
npm run reconcile:telemetry -- /path/to/PS04_Before_It_Breaks.xlsx
npm run uncertainty:frontier -- /path/to/PS04_Before_It_Breaks.xlsx --change CH009
npm run counterfactual -- /path/to/PS04_Before_It_Breaks.xlsx --change CH009 --scenario scenarios/L097-hard-confirmed.json
npm run change-proof -- --change CH009
npm run change-proof -- --change CH009 --scenario scenarios/COMPOUND-001.json
npm run benchmark:graph
npm audit --audit-level=high
git status --short
git diff --check
```

All quality commands must exit 0. Report actual counts; do not infer them.

## Conventions

- Strict TypeScript, NodeNext ESM, `.js` import specifiers.
- Keep traversal and validation pure; no I/O inside the engine.
- Preserve deterministic ordering. If you add an iteration over a `Map` or
  `Set` that reaches output, sort it first or prove the insertion order is
  deterministic.
- New non-trivial logic needs a focused test. New rule interpretations need a
  test plus a docs/rules.md update.
- If you take a deliberate shortcut, comment it as:
  `shortcut: <limit>, <when to upgrade>`.
- The web frontend never recalculates risk, paths or reconciliation; it only
  renders results from the local API backed by the existing engines.
- Frontend tests run in jsdom under the same Vitest invocation (`web/src/**`).
- The local app binds to 127.0.0.1 only; workbook imports use random temp files
  and always clean up.

## Change map

- Rule behavior: `src/domain/change-types.ts`, `src/engine/classify-edge-risk.ts`,
  `src/engine/analyze-change.ts`, then `docs/rules.md`.
- Record shape: `src/domain/types.ts`, `src/validation/schemas.ts`, fixtures.
- Ordering: `src/graph/adjacency.ts`, `src/graph/reachability.ts`,
  `src/engine/result-builder.ts`; covered by deterministic-output tests.
- Public API: `src/index.ts`, README.
- Telemetry reconciliation: `src/intelligence/telemetry/`, then `docs/telemetry-reconciliation.md`; preserve exact directed-pair identity and official-engine isolation.
- Uncertainty frontier: `src/intelligence/uncertainty/frontier-analysis.ts`, then `docs/uncertainty-frontier.md`; preserve R2/R3 relevance and one promotion per edge.
- Counterfactual overlay: `src/intelligence/uncertainty/scenario-overlay.ts`, `counterfactual-engine.ts`, then `docs/counterfactual-analysis.md`; preserve dataset immutability and `HYPOTHETICAL` labeling.
- Compound ordering/validation: `src/intelligence/uncertainty/scenario-validation.ts`, `scenario-overlay.ts`, then `docs/compound-scenarios.md`; preserve atomic application and contract-null versus exclusion.
- Change Proof: `src/intelligence/proof/`, then `docs/change-proof.md`; preserve original-record evidence, deterministic recommendations, and fingerprint reproducibility.
- Stress graphs: `src/intelligence/stress/generator.ts`, `scripts/benchmark-graph.mjs`, then `docs/stress-testing.md`; preserve seeding, validation, and safeguards.
- Application API/server: `src/app/`, `scripts/run-app.mjs`, then `docs/product-architecture.md` and `docs/security-model.md`; preserve loopback-only binding, Zod validation, and engine authority.
- Frontend workspace: `web/src/`, then `docs/user-guide.md`; preserve real engine wiring (no duplicated calculations, no fabricated data) and accessible, labelled status indicators.

## Tests are specification

The suite includes exact R4 matrix coverage, first-hop contract cases, R3
cycle/root-return cases, path tie-breaks, dataset integrity failures, telemetry
isolation, permutation determinism, telemetry direction/parallel-pair/statistics
cases, reconciliation isolation, a randomized differential check against
exhaustive path enumeration, uncertainty relevance/outcomes, scenario validation,
overlay immutability, added/removed/risk/path diffs, telemetry-only isolation,
deterministic frontier/counterfactual reports, compound operation-order
invariance, contract-null versus exclusion, additive/synergistic assumptions,
proof evidence/fingerprints/recommendations, and seeded stress-graph shape and
delta checks. Do not weaken an assertion to make a change pass; decide which
behavior is correct and update docs with the code.
