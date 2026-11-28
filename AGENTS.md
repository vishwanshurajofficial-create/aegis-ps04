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
- Do not claim that synthetic fixtures reproduce the real PS-04 workbook.

## Required commands before declaring work complete

```bash
npm run typecheck
npm run build
npm test
npm run test:coverage
npm run reconcile:telemetry -- /path/to/PS04_Before_It_Breaks.xlsx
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

## Change map

- Rule behavior: `src/domain/change-types.ts`, `src/engine/classify-edge-risk.ts`,
  `src/engine/analyze-change.ts`, then `docs/rules.md`.
- Record shape: `src/domain/types.ts`, `src/validation/schemas.ts`, fixtures.
- Ordering: `src/graph/adjacency.ts`, `src/graph/reachability.ts`,
  `src/engine/result-builder.ts`; covered by deterministic-output tests.
- Public API: `src/index.ts`, README.
- Telemetry reconciliation: `src/intelligence/telemetry/`, then `docs/telemetry-reconciliation.md`; preserve exact directed-pair identity and official-engine isolation.

## Tests are specification

The suite includes exact R4 matrix coverage, first-hop contract cases, R3
cycle/root-return cases, path tie-breaks, dataset integrity failures, telemetry
isolation, permutation determinism, telemetry direction/parallel-pair/statistics
cases, reconciliation isolation, and a randomized differential check against
exhaustive path enumeration. Do not weaken an assertion to make a change pass;
decide which behavior is correct and update docs with the code.
