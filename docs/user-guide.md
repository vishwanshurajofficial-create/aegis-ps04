# AEGIS User Guide

AEGIS runs locally. Start it with a workbook:

```bash
npm run build && npm run build:web
npm run app -- --workbook ~/Downloads/INNOVEDAM_2026_Participant_Pack/PS04_Before_It_Breaks.xlsx
```

Then open `http://127.0.0.1:5173`. You can also import the workbook from the
sidebar or the onboarding screen (drag-and-drop or file picker). Everything is
processed locally; nothing leaves the machine.

The banner `SIMULATED ENTERPRISE DATA · LOCAL ENVIRONMENT` is a standing reminder
that the dataset is the supplied simulated workbook, not a real company.

## 1. Command Center

Ecosystem overview computed from the loaded workbook: component and dependency
counts, unique directed pairs, telemetry observations, practice change count,
dependency cycles, R4-uncertain dependencies and the reconciliation summary.
Quick actions jump straight into analysis, architecture, uncertainty, scenarios
and proofs. The data integrity panel shows validation state; the activity list
shows this session's runs only (persisted reports live under `reports/`).

## 2. Architecture Explorer

The declared architecture as a Cytoscape graph. Arrows point provider → consumer
(R1). Click nodes for identity, providers, consumers and telemetry evidence;
click edges for the full original dependency record and its reconciliation status.
Search, filter by domain/strength/evidence, toggle labels, zoom, fit and reset.
Pick any change in the toolbar to overlay its impact paths: the root is teal,
High/Degraded/Uncertain paths keep their colours, and everything else dims.

## 3. Change Simulator

Select any of the 36 practice changes and run the official engine. The impact
table shows component, name, domain, risk (always with its text label), hop
count, the exact path and the supporting dependency records. Sort, search and
filter freely; select a row to inspect its path and evidence and to open it in
the Architecture Explorer. Export the exact result as JSON.

## 4. Intelligence Explorer

Declared-versus-observed reconciliation (0.3A). Three categories: declared and
observed, declared but not observed in this sample (never "dead" — the sample may
simply not cover them), and observed but not declared (candidate discrepancies
that are never inserted into the official graph). Inspect observation counts,
reported calls, OK/Retry/Timeout splits, latency statistics and the observation
window. Export JSON or Markdown.

## 5. Uncertainty Frontier

For a selected change, every R4-uncertain dependency is tested with a single
hypothetical promotion (Hard + Confirmed) and the exact difference is reported:
changed affected set, changed risk, changed path, or no change to the best result.
Select an entry to see the original record, why it is uncertain, its telemetry
status and the baseline-versus-hypothetical comparison.

## 6. Scenario Laboratory

Build compound counterfactuals: multiple independent overrides and exclusions on
one scenario. Per field you can preserve the original value, set a hypothetical
value, or simulate a missing value (explicit null). `contractType: null` keeps the
edge but drops its known contract classification; `EXCLUDE_DEPENDENCY` removes the
whole edge from the hypothetical graph only. Evaluate to see BASELINE versus
HYPOTHETICAL side by side with added/removed components, risk transitions and path
transitions. Import/export scenarios as JSON. Everything is labelled
`HYPOTHETICAL SCENARIO — NOT AN OBSERVED FACT`.

## 7. Change Proof Studio

Generate a reproducible engineering assessment: change definition, baseline
assessment, assumptions, impact comparison, evidence provenance, deterministic
recommendations, SHA-256 reproducibility fingerprints and explicit limitations.
Baseline or hypothetical (compound) proofs. Download JSON or Markdown, or print.
Fingerprints support artifact integrity — they are not an external attestation,
and recommendations are not deployment approvals.

## 8. Benchmark Console

Practice mode runs any of the 36 public changes and shows predicted
component/risk pairs with paths, plus side-by-side comparison of two runs.
Unseen input mode accepts a judge-supplied change (form or JSON paste), validates
it, and analyzes it on a temporary immutable dataset labelled
`UNSEEN INPUT — MODEL PREDICTION`. No answer keys are loaded; the original 36
Changes records are never modified.
