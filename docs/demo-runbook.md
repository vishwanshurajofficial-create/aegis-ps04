# AEGIS Demo Runbook — Eight Minutes

Preparation: `npm run build && npm run build:web`, then
`npm run app -- --workbook ~/Downloads/INNOVEDAM_2026_Participant_Pack/PS04_Before_It_Breaks.xlsx`
and open `http://127.0.0.1:5173`. Rehearse once end to end before presenting.

## Minute 0–1 — Problem and value

A single change to one component can expose many others through declared
dependencies. Engineers need to understand that exposure *before* the change.
AEGIS answers: what could be affected, why, on which paths, backed by which
evidence, and what remains unknown. Point at the Command Center metrics (60
components, 107 dependencies, 600 observations, 36 practice changes) while
saying this. Stress: simulated risk exposure, not outage prediction.

## Minute 1–2 — Architecture

Open the Architecture Explorer. Show the real graph, the provider → consumer
arrows (R1), an edge's full record and its telemetry reconciliation status.
Select a change in the highlight dropdown: root in teal, risk-coloured paths,
dimmed unaffected area. Mention cycle handling: traversal states terminate,
root-return is preserved.

## Minute 2–5 — Product demonstration

1. **Change Simulator** — pick `CH009`, run it. Show root High, 20 affected,
   the impact table, one selected path with its dependency evidence, and the
   explicit disclaimer.
2. **Uncertainty Frontier** — same change. 33 uncertain dependencies, 6 relevant,
   4 outcome-changing. Open one entry: original record, why uncertain, telemetry
   status, baseline versus hypothetical best path.
3. **Scenario Laboratory** — load `scenarios/COMPOUND-001.json` (or build two
   overrides live). Evaluate: BASELINE versus HYPOTHETICAL side by side, risk
   transitions listed. Emphasise `contractType: null` versus `EXCLUDE_DEPENDENCY`.
4. **Change Proof Studio** — generate the compound proof. Scroll: assumptions,
   evidence, recommendations, fingerprints. Offer the JSON/Markdown download.

## Minute 5–6 — Unseen benchmark

Open the Benchmark Console → Unseen input mode. Accept a judge-supplied change
live (e.g. component + "API incompatible"), run it. The label reads
`UNSEEN INPUT — MODEL PREDICTION`. Note: validated input, temporary immutable
dataset, original 36 records untouched, no answer key required.

## Minute 6–8 — Technical defence

- R1–R6 implemented exactly; R4 matrix is pure precedence logic; R5 is
  weakest-edge path risk with strongest-path selection and deterministic
  tie-breaks.
- Evidence semantics: declared records are authoritative, telemetry is
  sample-bounded evidence, observed-but-undeclared pairs are never promoted.
- Compound scenarios are atomic overlays on a clone; results are labelled
  hypothetical; dataset fingerprints prove reproducibility, not correctness.
- Limitations to state out loud: synthetic enterprise data, sample-bounded
  telemetry, no real-outage claims, no deployment approval.

## Do not

- Do not claim benchmark pass percentages (no reference key exists).
- Do not present the synthetic workbook as real company data.
- Do not demo features that are not running live.
